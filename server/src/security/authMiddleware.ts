import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User, UserRole } from '../models/User.js';
import { hasPermissions, Permission } from './rbac.js';
import { recordAuditLog } from './auditService.js';

export interface AuthActor {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  department?: string;
  ipAddress: string;
}

declare global {
  namespace Express {
    interface Request {
      actor?: AuthActor;
    }
  }
}

export function signAuthToken(payload: { userId: string; email: string; name: string; role: UserRole }): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] });
}

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const tokenFromQuery = typeof req.query.token === 'string' ? req.query.token : undefined;
    const rawToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : tokenFromQuery;

    if (!rawToken) {
      res.status(401).json({ error: 'Authentication required. Provide a valid Bearer token.' });
      return;
    }

    const decoded = jwt.verify(rawToken, env.jwtSecret) as {
      userId: string;
      email: string;
      name: string;
      role: UserRole;
    };

    const user = await User.findOne({ userId: decoded.userId }).lean();
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Account inactive or not found.' });
      return;
    }

    req.actor = {
      userId: user.userId,
      email: user.email,
      name: user.name,
      role: user.role,
      department: user.department,
      ipAddress: req.ip || req.socket.remoteAddress || '127.0.0.1'
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requirePermissions(...required: Permission[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.actor) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const check = hasPermissions(req.actor.role, required);
    if (!check.allowed) {
      await recordAuditLog({
        actorId: req.actor.userId,
        actorEmail: req.actor.email,
        actorRole: req.actor.role,
        actionId: `api.${req.method.toLowerCase()}.${req.baseUrl}`,
        resourceType: req.baseUrl.replace('/api/', '') || 'API',
        status: 'BLOCKED',
        ipAddress: req.actor.ipAddress,
        message: `RBAC blocked ${req.actor.role} from ${req.method} ${req.originalUrl}. Missing permissions: ${check.missing.join(', ')}`
      });

      res.status(403).json({
        error: 'Permission denied',
        role: req.actor.role,
        missingPermissions: check.missing,
        message: `Role ${req.actor.role} lacks required permission(s): ${check.missing.join(', ')}`
      });
      return;
    }

    next();
  };
}
