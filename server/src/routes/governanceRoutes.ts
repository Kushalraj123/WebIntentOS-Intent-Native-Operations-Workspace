import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { AuditLog } from '../models/AuditLog.js';
import { User, UserRole } from '../models/User.js';
import { Product } from '../models/Product.js';
import { Customer } from '../models/Customer.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { AppSettings } from '../models/AppSettings.js';
import { authenticate, requirePermissions } from '../security/authMiddleware.js';
import { ALL_PERMISSIONS, getPermissionsForRole, hasPermissions, Permission, ROLE_PERMISSIONS } from '../security/rbac.js';
import { recordAuditLog } from '../security/auditService.js';
import { seedDatabase } from '../db/seedData.js';
import { env } from '../config/env.js';
import { getDatabaseMode } from '../db/connection.js';

export const governanceRouter = Router();
governanceRouter.use(authenticate);

// ======================== WORKFLOW MONITOR ========================
governanceRouter.get('/workflows', requirePermissions('workflows:read'), async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const filter: Record<string, unknown> = {};
  if (status && status !== 'ALL') filter.status = status;

  const items = await WorkflowRun.find(filter).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ items });
});

governanceRouter.get('/workflows/:workflowId', requirePermissions('workflows:read'), async (req, res) => {
  const run = await WorkflowRun.findOne({ workflowId: req.params.workflowId }).lean();
  if (!run) {
    res.status(404).json({ error: 'Workflow run not found.' });
    return;
  }
  res.json({ workflow: run });
});

// ======================== AUDIT HISTORY ========================
governanceRouter.get('/audit', requirePermissions('audit:read'), async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 25)));

  const filter: Record<string, unknown> = {};
  if (status && status !== 'ALL') filter.status = status;
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ auditId: rx }, { actorEmail: rx }, { actionId: rx }, { resourceId: rx }, { message: rx }];
  }

  const [items, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter)
  ]);

  res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
});

// ======================== USER MANAGEMENT ========================
governanceRouter.get('/users', requirePermissions('users:read'), async (_req, res) => {
  const users = await User.find({}, { passwordHash: 0 }).sort({ userId: 1 }).lean();
  res.json({ items: users });
});

governanceRouter.post('/users', requirePermissions('users:write'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    password: z.string().min(6),
    role: z.enum(['ADMIN', 'MANAGER', 'ANALYST', 'STAFF']),
    department: z.string().min(2)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user payload.', details: parsed.error.issues });
    return;
  }

  const exists = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (exists) {
    res.status(409).json({ error: 'A user with this email already exists.' });
    return;
  }

  const count = await User.countDocuments();
  const userId = `USR-${1001 + count + Math.floor(Math.random() * 50)}`;
  const passwordHash = await bcrypt.hash(parsed.data.password, 10);

  const created = await User.create({
    userId,
    name: parsed.data.name,
    email: parsed.data.email.toLowerCase(),
    passwordHash,
    role: parsed.data.role,
    department: parsed.data.department,
    isActive: true
  });

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.user.create',
    resourceType: 'User',
    resourceId: created.userId,
    status: 'VERIFIED',
    afterState: { userId: created.userId, email: created.email, role: created.role },
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Created user ${created.email} with role ${created.role}.`
  });

  res.status(201).json({
    user: {
      userId: created.userId,
      name: created.name,
      email: created.email,
      role: created.role,
      department: created.department,
      isActive: created.isActive
    }
  });
});

governanceRouter.patch('/users/:userId', requirePermissions('users:write'), async (req, res) => {
  const schema = z.object({
    role: z.enum(['ADMIN', 'MANAGER', 'ANALYST', 'STAFF']).optional(),
    isActive: z.boolean().optional(),
    department: z.string().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user update.' });
    return;
  }

  const uid = String(req.params.userId).toUpperCase();
  const before = await User.findOne({ userId: uid }).lean();
  if (!before) {
    res.status(404).json({ error: `User ${uid} not found.` });
    return;
  }

  const updated = await User.findOneAndUpdate({ userId: uid }, { $set: parsed.data }, { new: true, projection: { passwordHash: 0 } }).lean();

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.user.update',
    resourceType: 'User',
    resourceId: uid,
    status: 'VERIFIED',
    beforeState: { role: before.role, isActive: before.isActive },
    afterState: { role: updated?.role, isActive: updated?.isActive },
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Updated user ${uid} role/status.`
  });

  res.json({ user: updated });
});

// ======================== PERMISSIONS MATRIX & SIMULATOR ========================
governanceRouter.get('/permissions', requirePermissions('permissions:read'), (_req, res) => {
  res.json({
    allPermissions: ALL_PERMISSIONS,
    roles: ROLE_PERMISSIONS
  });
});

governanceRouter.post('/permissions/simulate', requirePermissions('permissions:read'), (req, res) => {
  const schema = z.object({
    role: z.enum(['ADMIN', 'MANAGER', 'ANALYST', 'STAFF']),
    permissions: z.array(z.string())
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid simulation input.' });
    return;
  }

  const result = hasPermissions(parsed.data.role as UserRole, parsed.data.permissions as Permission[]);
  res.json({
    role: parsed.data.role,
    grantedPermissions: getPermissionsForRole(parsed.data.role as UserRole),
    ...result
  });
});

// ======================== SETTINGS ========================
governanceRouter.get('/settings', requirePermissions('settings:read'), async (_req, res) => {
  const settings = await AppSettings.findOne({ key: 'global' }).lean();
  res.json({
    settings,
    runtime: {
      databaseMode: getDatabaseMode(),
      llmConfigured: Boolean(env.geminiApiKey || env.openaiApiKey),
      aiProvider: env.geminiApiKey ? `Gemini (${env.aiModel})` : env.openaiApiKey ? 'OpenAI' : 'Deterministic Demo Engine'
    }
  });
});

governanceRouter.patch('/settings', requirePermissions('settings:write'), async (req, res) => {
  const schema = z.object({
    costWeights: z
      .object({
        actionCount: z.number().min(1),
        executionTime: z.number().min(0),
        risk: z.number().min(0),
        resourceUsage: z.number().min(0)
      })
      .optional(),
    requireApprovalForHighRisk: z.boolean().optional(),
    aiProviderMode: z.enum(['auto', 'demo-deterministic', 'llm-structured']).optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings update.' });
    return;
  }

  const updated = await AppSettings.findOneAndUpdate(
    { key: 'global' },
    { $set: { ...parsed.data, updatedBy: req.actor!.userId } },
    { new: true, upsert: true }
  ).lean();

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.settings.update',
    resourceType: 'AppSettings',
    resourceId: 'global',
    status: 'VERIFIED',
    afterState: parsed.data,
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: 'Updated global planner cost weights / AI engine configuration.'
  });

  res.json({ settings: updated });
});

governanceRouter.post('/settings/reset-demo', requirePermissions('settings:write'), async (req, res) => {
  const result = await seedDatabase({ forceReset: true });
  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'system.resetDemo',
    resourceType: 'Database',
    resourceId: 'webintentos',
    status: 'VERIFIED',
    afterState: result.counts,
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: 'Admin reset operational database to fresh seeded demo state.'
  });
  res.json(result);
});

// ======================== GLOBAL SEARCH ========================
governanceRouter.get('/search', async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q) {
    res.json({ products: [], customers: [], orders: [], payments: [] });
    return;
  }

  const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const [products, customers, orders, payments] = await Promise.all([
    Product.find({ $or: [{ productId: rx }, { name: rx }, { category: rx }] }).limit(5).lean(),
    Customer.find({ $or: [{ customerId: rx }, { name: rx }, { email: rx }] }).limit(5).lean(),
    Order.find({ $or: [{ orderId: rx }, { customerName: rx }] }).limit(5).lean(),
    Payment.find({ $or: [{ paymentId: rx }, { orderId: rx }, { failureCode: rx }] }).limit(5).lean()
  ]);

  res.json({ products, customers, orders, payments });
});
