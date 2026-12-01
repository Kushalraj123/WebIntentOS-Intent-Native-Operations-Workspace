import { Router } from 'express';
import { z } from 'zod';
import { Customer } from '../models/Customer.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { authenticate, requirePermissions } from '../security/authMiddleware.js';
import { recordAuditLog } from '../security/auditService.js';

// ======================== CUSTOMERS ========================
export const customersRouter = Router();
customersRouter.use(authenticate);

customersRouter.get('/', requirePermissions('customers:read'), async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const tier = typeof req.query.tier === 'string' ? req.query.tier.trim() : '';
  const minSpend = req.query.minSpend ? Number(req.query.minSpend) : undefined;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

  const filter: Record<string, unknown> = {};
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ customerId: rx }, { name: rx }, { email: rx }, { city: rx }];
  }
  if (tier && tier !== 'ALL') filter.tier = tier;
  if (minSpend !== undefined && !Number.isNaN(minSpend)) filter.totalSpent = { $gte: minSpend };

  const [items, total] = await Promise.all([
    Customer.find(filter)
      .sort({ totalSpent: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Customer.countDocuments(filter)
  ]);

  res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
});

customersRouter.post('/', requirePermissions('customers:write'), async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    phone: z.string().min(6),
    city: z.string().min(2),
    tier: z.enum(['STANDARD', 'SILVER', 'GOLD', 'PLATINUM']).default('STANDARD')
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid customer data.', details: parsed.error.issues });
    return;
  }

  const count = await Customer.countDocuments();
  const customerId = `CUST-${1001 + count + Math.floor(Math.random() * 50)}`;
  const created = await Customer.create({ customerId, ...parsed.data });

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.customer.create',
    resourceType: 'Customer',
    resourceId: created.customerId,
    status: 'VERIFIED',
    afterState: { customerId: created.customerId, name: created.name },
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Created customer ${created.customerId}.`
  });

  res.status(201).json({ customer: created });
});

customersRouter.get('/export', requirePermissions('customers:read'), async (_req, res) => {
  const items = await Customer.find({}).sort({ totalSpent: -1 }).lean();
  const headers = ['Customer ID', 'Name', 'Email', 'Phone', 'City', 'Tier', 'Total Orders', 'Total Spent (INR)'];
  const rows = items.map((c) => [c.customerId, c.name, c.email, c.phone, c.city, c.tier, c.totalOrders, c.totalSpent]);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="customers.csv"');
  res.send([headers.join(','), ...rows.map((r) => r.join(','))].join('\n'));
});

// ======================== ORDERS ========================
export const ordersRouter = Router();
ordersRouter.use(authenticate);

ordersRouter.get('/', requirePermissions('orders:read'), async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const overdueDays = req.query.overdueDays ? Number(req.query.overdueDays) : undefined;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

  const filter: Record<string, unknown> = {};
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ orderId: rx }, { customerName: rx }, { shippingCity: rx }, { paymentId: rx }];
  }
  if (status && status !== 'ALL') filter.status = status;
  if (overdueDays && !Number.isNaN(overdueDays)) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - overdueDays);
    filter.status = 'PENDING';
    filter.createdAt = { $lte: cutoff };
  }

  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter)
  ]);

  res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
});

ordersRouter.patch('/:orderId/status', requirePermissions('orders:write'), async (req, res) => {
  const schema = z.object({
    status: z.enum(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'])
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }

  const oid = String(req.params.orderId).toUpperCase();
  const before = await Order.findOne({ orderId: oid }).lean();
  if (!before) {
    res.status(404).json({ error: `Order ${oid} not found.` });
    return;
  }

  const updated = await Order.findOneAndUpdate({ orderId: oid }, { $set: { status: parsed.data.status } }, { new: true }).lean();

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.order.updateStatus',
    resourceType: 'Order',
    resourceId: oid,
    status: 'VERIFIED',
    beforeState: { status: before.status },
    afterState: { status: updated?.status },
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Order ${oid} status updated from ${before.status} to ${updated?.status}.`
  });

  res.json({ order: updated });
});

ordersRouter.get('/export', requirePermissions('orders:read'), async (_req, res) => {
  const items = await Order.find({}).sort({ createdAt: -1 }).lean();
  const headers = ['Order ID', 'Customer', 'City', 'Amount (INR)', 'Status', 'Payment Status', 'Payment ID', 'Created At'];
  const rows = items.map((o) => [
    o.orderId,
    o.customerName,
    o.shippingCity,
    o.totalAmount,
    o.status,
    o.paymentStatus,
    o.paymentId,
    new Date(o.createdAt).toISOString()
  ]);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="orders.csv"');
  res.send([headers.join(','), ...rows.map((r) => r.join(','))].join('\n'));
});

// ======================== PAYMENTS ========================
export const paymentsRouter = Router();
paymentsRouter.use(authenticate);

paymentsRouter.get('/', requirePermissions('payments:read'), async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

  const filter: Record<string, unknown> = {};
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ paymentId: rx }, { orderId: rx }, { customerName: rx }, { gateway: rx }, { failureCode: rx }];
  }
  if (status && status !== 'ALL') filter.status = status;

  const [items, total] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter)
  ]);

  res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit) });
});

paymentsRouter.get('/:paymentId/investigate', requirePermissions('payments:read', 'payments:investigate'), async (req, res) => {
  const pid = String(req.params.paymentId).toUpperCase();
  const payment = await Payment.findOne({ paymentId: pid }).lean();
  if (!payment) {
    res.status(404).json({ error: `Payment ${pid} not found.` });
    return;
  }
  const order = await Order.findOne({ orderId: payment.orderId }).lean();
  res.json({ payment, order });
});

paymentsRouter.get('/export', requirePermissions('payments:read'), async (_req, res) => {
  const items = await Payment.find({}).sort({ createdAt: -1 }).lean();
  const headers = ['Payment ID', 'Order ID', 'Customer', 'Amount (INR)', 'Method', 'Gateway', 'Status', 'Failure Code'];
  const rows = items.map((p) => [
    p.paymentId,
    p.orderId,
    p.customerName,
    p.amount,
    p.method,
    p.gateway,
    p.status,
    p.failureCode || ''
  ]);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="payments.csv"');
  res.send([headers.join(','), ...rows.map((r) => r.join(','))].join('\n'));
});
