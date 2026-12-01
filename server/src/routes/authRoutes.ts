import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';
import { authenticate, signAuthToken } from '../security/authMiddleware.js';
import { getPermissionsForRole } from '../security/rbac.js';
import { recordAuditLog } from '../security/auditService.js';

export const authRouter = Router();

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4)
});

authRouter.post('/login', async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid email or password format.' });
    return;
  }

  const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (!user || !user.isActive) {
    res.status(401).json({ error: 'Invalid credentials or inactive account.' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials.' });
    return;
  }

  user.lastLoginAt = new Date();
  await user.save();

  const token = signAuthToken({
    userId: user.userId,
    email: user.email,
    name: user.name,
    role: user.role
  });

  await recordAuditLog({
    actorId: user.userId,
    actorEmail: user.email,
    actorRole: user.role,
    actionId: 'auth.login',
    resourceType: 'Session',
    resourceId: user.userId,
    status: 'SUCCESS',
    ipAddress: req.ip || '127.0.0.1',
    message: `User ${user.email} (${user.role}) authenticated.`
  });

  res.json({
    token,
    user: {
      userId: user.userId,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      permissions: getPermissionsForRole(user.role)
    }
  });
});

authRouter.get('/me', authenticate, (req, res) => {
  res.json({
    user: {
      ...req.actor,
      permissions: getPermissionsForRole(req.actor!.role)
    }
  });
});

authRouter.get('/demo-accounts', (_req, res) => {
  res.json({
    accounts: [
      { email: 'admin@webintentos.io', role: 'ADMIN', name: 'Aarav Mehta', note: 'Full access across all modules and approvals' },
      { email: 'manager@webintentos.io', role: 'MANAGER', name: 'Priya Nair', note: 'Operations, inventory, orders, and reports' },
      { email: 'analyst@webintentos.io', role: 'ANALYST', name: 'Rohan Kulkarni', note: 'Read-only analytics, comparisons & reports (mutations blocked)' },
      { email: 'staff@webintentos.io', role: 'STAFF', name: 'Sneha Verma', note: 'Warehouse inventory & order fulfillment updates' }
    ]
  });
});
