import { Router } from 'express';
import { z } from 'zod';
import { Product } from '../models/Product.js';
import { authenticate, requirePermissions } from '../security/authMiddleware.js';
import { recordAuditLog } from '../security/auditService.js';

export const productsRouter = Router();
productsRouter.use(authenticate);

productsRouter.get('/', requirePermissions('products:read'), async (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const sortField = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'productId';
  const sortOrder = req.query.sortDir === 'desc' ? -1 : 1;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

  const filter: Record<string, unknown> = {};
  if (search) {
    const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ productId: rx }, { name: rx }, { sku: rx }, { brand: rx }, { tags: rx }];
  }
  if (category && category !== 'ALL') filter.category = category;
  if (status && status !== 'ALL') filter.status = status;

  const allowedSorts = new Set(['productId', 'name', 'price', 'stock', 'totalSalesUnits', 'totalRevenue', 'rating']);
  const safeSort = allowedSorts.has(sortField) ? sortField : 'productId';

  const [items, total, categories] = await Promise.all([
    Product.find(filter)
      .sort({ [safeSort]: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
    Product.distinct('category')
  ]);

  res.json({ items, total, page, limit, totalPages: Math.ceil(total / limit), categories });
});

productsRouter.get('/export', requirePermissions('products:read'), async (_req, res) => {
  const items = await Product.find({}).sort({ productId: 1 }).lean();
  const headers = ['Product ID', 'SKU', 'Name', 'Category', 'Brand', 'Price (INR)', 'Stock', 'Status', 'Units Sold', 'Revenue (INR)'];
  const rows = items.map((p) => [
    p.productId,
    p.sku,
    `"${p.name.replace(/"/g, '""')}"`,
    p.category,
    p.brand,
    p.price,
    p.stock,
    p.status,
    p.totalSalesUnits,
    p.totalRevenue
  ]);
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="products_catalog.csv"');
  res.send(csv);
});

const CreateProductSchema = z.object({
  name: z.string().min(2),
  sku: z.string().min(2),
  category: z.string().min(2),
  brand: z.string().min(1),
  price: z.number().positive(),
  costPrice: z.number().nonnegative().default(0),
  stock: z.number().int().nonnegative(),
  reorderLevel: z.number().int().nonnegative().default(15),
  description: z.string().default('')
});

productsRouter.post('/', requirePermissions('products:write'), async (req, res) => {
  const parsed = CreateProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid product payload.', details: parsed.error.issues });
    return;
  }

  const count = await Product.countDocuments();
  const productId = `P-${1001 + count + Math.floor(Math.random() * 90)}`;
  const status = parsed.data.stock === 0 ? 'OUT_OF_STOCK' : parsed.data.stock <= parsed.data.reorderLevel ? 'LOW_STOCK' : 'ACTIVE';

  const created = await Product.create({
    productId,
    ...parsed.data,
    status,
    tags: [parsed.data.category.toLowerCase(), parsed.data.brand.toLowerCase()]
  });

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.product.create',
    resourceType: 'Product',
    resourceId: created.productId,
    status: 'VERIFIED',
    afterState: { productId: created.productId, name: created.name, price: created.price, stock: created.stock },
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Created product ${created.productId} (${created.name}).`
  });

  res.status(201).json({ product: created });
});

const UpdateProductSchema = z.object({
  name: z.string().min(2).optional(),
  price: z.number().positive().optional(),
  stock: z.number().int().nonnegative().optional(),
  reorderLevel: z.number().int().nonnegative().optional(),
  category: z.string().optional(),
  description: z.string().optional()
});

productsRouter.patch('/:productId', requirePermissions('products:write'), async (req, res) => {
  const parsed = UpdateProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid product update payload.', details: parsed.error.issues });
    return;
  }

  const pid = String(req.params.productId).toUpperCase();
  const before = await Product.findOne({ productId: pid }).lean();
  if (!before) {
    res.status(404).json({ error: `Product ${pid} not found.` });
    return;
  }

  const nextStock = parsed.data.stock ?? before.stock;
  const nextReorder = parsed.data.reorderLevel ?? before.reorderLevel;
  const nextStatus = nextStock === 0 ? 'OUT_OF_STOCK' : nextStock <= nextReorder ? 'LOW_STOCK' : 'ACTIVE';

  const updated = await Product.findOneAndUpdate(
    { productId: pid },
    { $set: { ...parsed.data, status: nextStatus } },
    { new: true }
  ).lean();

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.product.update',
    resourceType: 'Product',
    resourceId: pid,
    status: 'VERIFIED',
    beforeState: { price: before.price, stock: before.stock, status: before.status },
    afterState: { price: updated?.price, stock: updated?.stock, status: updated?.status },
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Updated product ${pid} via traditional UI.`
  });

  res.json({ product: updated });
});

productsRouter.patch('/:productId/stock', requirePermissions('inventory:write'), async (req, res) => {
  const schema = z.object({ stock: z.number().int().min(0) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid non-negative integer stock is required.' });
    return;
  }

  const pid = String(req.params.productId).toUpperCase();
  const before = await Product.findOne({ productId: pid }).lean();
  if (!before) {
    res.status(404).json({ error: `Product ${pid} not found.` });
    return;
  }

  const nextStatus = parsed.data.stock === 0 ? 'OUT_OF_STOCK' : parsed.data.stock <= before.reorderLevel ? 'LOW_STOCK' : 'ACTIVE';
  const updated = await Product.findOneAndUpdate(
    { productId: pid },
    { $set: { stock: parsed.data.stock, status: nextStatus } },
    { new: true }
  ).lean();

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.inventory.updateStock',
    resourceType: 'Product',
    resourceId: pid,
    status: 'VERIFIED',
    beforeState: { stock: before.stock, status: before.status },
    afterState: { stock: updated?.stock, status: updated?.status },
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Inventory stock of ${pid} updated from ${before.stock} to ${updated?.stock}.`
  });

  res.json({ product: updated });
});

productsRouter.delete('/:productId', requirePermissions('products:write'), async (req, res) => {
  const pid = String(req.params.productId).toUpperCase();
  const deleted = await Product.findOneAndDelete({ productId: pid }).lean();
  if (!deleted) {
    res.status(404).json({ error: `Product ${pid} not found.` });
    return;
  }
  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.product.delete',
    resourceType: 'Product',
    resourceId: pid,
    status: 'VERIFIED',
    beforeState: { productId: deleted.productId, name: deleted.name },
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Deleted product ${pid}.`
  });
  res.json({ deleted: true, productId: pid });
});
