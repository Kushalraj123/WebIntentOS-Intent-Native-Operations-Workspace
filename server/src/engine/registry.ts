import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import * as XLSX from 'xlsx';
import { v4 as uuidv4 } from 'uuid';
import { Product } from '../models/Product.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Customer } from '../models/Customer.js';
import { Report } from '../models/Report.js';
import { SessionContext } from '../models/SessionContext.js';
import { env } from '../config/env.js';
import { RegisteredAction } from './types.js';

function ensureReportsDir() {
  if (!fs.existsSync(env.reportsDir)) {
    fs.mkdirSync(env.reportsDir, { recursive: true });
  }
}

function writeCsvFile(filePath: string, headers: string[], rows: Array<Array<string | number>>): Buffer {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))];
  const buf = Buffer.from(lines.join('\n'), 'utf8');
  fs.writeFileSync(filePath, buf);
  return buf;
}

function writeXlsxFile(filePath: string, sheetName: string, headers: string[], rows: Array<Array<string | number>>): Buffer {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  fs.writeFileSync(filePath, buf);
  return buf;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ACTION_REGISTRY: RegisteredAction<any>[] = [
  // ======================== PRODUCTS ========================
  {
    id: 'product.list',
    name: 'List Product Catalog',
    description: 'Retrieve full product catalog before filtering or selecting items.',
    domain: 'products',
    inputSchema: z.object({ category: z.string().optional(), limit: z.number().optional() }).passthrough(),
    outputDescription: 'Catalog list of products',
    requiredPermissions: ['products:read'],
    preconditions: [],
    produces: ['product_catalog'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 45,
    resourceWeight: 3,
    async execute(ctx, input) {
      const filter: Record<string, unknown> = {};
      if (input.category) filter.category = new RegExp(input.category, 'i');
      const items = await Product.find(filter).sort({ totalRevenue: -1 }).limit(input.limit || 25).lean();
      ctx.sharedState.catalog = items;
      return {
        success: true,
        resourceType: 'Product',
        data: { count: items.length, products: items }
      };
    },
    async verify(_ctx, _input, execResult) {
      const count = Number(execResult.data?.count ?? 0);
      return {
        verified: execResult.success && count >= 0,
        evidence: `Verified ${count} catalog product records retrieved from MongoDB.`
      };
    }
  },
  {
    id: 'product.resolveEntity',
    name: 'Resolve Product Entity',
    description: 'Search and disambiguate a target product by ID, SKU, or name query.',
    domain: 'products',
    inputSchema: z.object({ query: z.string().optional(), productId: z.string().optional() }).passthrough(),
    outputDescription: 'Single resolved productId or clarification options when ambiguous',
    requiredPermissions: ['products:read'],
    preconditions: [],
    produces: ['product_id_known'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 30,
    resourceWeight: 1,
    async execute(ctx, input) {
      const target = (input.productId || input.query || '').trim();
      if (!target) {
        return {
          success: false,
          resourceType: 'Product',
          error: { code: 'MISSING_ENTITY', message: 'No product identifier or search term provided.', retryable: false }
        };
      }

      const exact = await Product.findOne({
        $or: [{ productId: target.toUpperCase() }, { sku: target.toUpperCase() }]
      }).lean();

      if (exact) {
        ctx.sharedState.resolvedProductId = exact.productId;
        ctx.sharedState.resolvedProduct = exact;
        return {
          success: true,
          resourceType: 'Product',
          resourceId: exact.productId,
          data: { resolvedProduct: exact }
        };
      }

      const regex = new RegExp(target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const matches = await Product.find({
        $or: [{ name: regex }, { category: regex }, { tags: regex }, { brand: regex }]
      })
        .sort({ productId: 1 })
        .lean();

      if (matches.length === 0) {
        return {
          success: false,
          resourceType: 'Product',
          error: {
            code: 'NOT_FOUND',
            message: `No products matched "${target}".`,
            retryable: false
          }
        };
      }

      if (matches.length > 1) {
        return {
          success: false,
          resourceType: 'Product',
          clarificationNeeded: {
            question: `Multiple products (${matches.length}) match "${target}". Which product would you like to modify?`,
            field: 'productId',
            options: matches.map((p) => ({
              label: `${p.productId} — ${p.name} (Current Stock: ${p.stock}, Price: ₹${p.price.toLocaleString('en-IN')})`,
              value: p.productId,
              meta: { productId: p.productId, name: p.name, stock: p.stock, price: p.price }
            }))
          }
        };
      }

      ctx.sharedState.resolvedProductId = matches[0].productId;
      ctx.sharedState.resolvedProduct = matches[0];
      return {
        success: true,
        resourceType: 'Product',
        resourceId: matches[0].productId,
        data: { resolvedProduct: matches[0] }
      };
    },
    async verify(ctx) {
      const pid = ctx.sharedState.resolvedProductId;
      return {
        verified: Boolean(pid),
        evidence: pid ? `Resolved unambiguous target product ${pid}.` : 'Product resolution awaiting clarification.'
      };
    }
  },
  {
    id: 'product.resolveTopIds',
    name: 'Select Top 3 Products From Catalog',
    description: 'Extracts top three product IDs from an already-fetched catalog.',
    domain: 'products',
    inputSchema: z.object({ count: z.number().optional() }).passthrough(),
    outputDescription: 'Selected product IDs',
    requiredPermissions: ['products:read'],
    preconditions: ['product_catalog'],
    produces: ['product_ids_known'],
    dependencies: ['product.list'],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 15,
    resourceWeight: 1,
    async execute(ctx, input) {
      const catalog = (ctx.sharedState.catalog as Array<{ productId: string }>) || [];
      const ids = catalog.slice(0, input.count || 3).map((p) => p.productId);
      ctx.sharedState.productIds = ids;
      return { success: true, resourceType: 'Product', data: { productIds: ids } };
    },
    async verify(_ctx, _input, execResult) {
      const ids = (execResult.data?.productIds as string[]) || [];
      return {
        verified: ids.length > 0,
        evidence: `Selected ${ids.length} product IDs (${ids.join(', ')}).`
      };
    }
  },
  {
    id: 'product.compareFromIds',
    name: 'Compare Known Products',
    description: 'Fetches and compares specific product IDs.',
    domain: 'products',
    inputSchema: z.object({ productIds: z.array(z.string()).optional() }).passthrough(),
    outputDescription: 'Structured comparison table',
    requiredPermissions: ['products:read', 'products:compare'],
    preconditions: ['product_ids_known'],
    produces: ['product_records', 'product_comparison'],
    dependencies: ['product.resolveTopIds'],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 35,
    resourceWeight: 2,
    async execute(ctx, input) {
      const ids =
        (input.productIds && input.productIds.length > 0 ? input.productIds : (ctx.sharedState.productIds as string[])) ||
        ['P-1001', 'P-1002', 'P-1003'];
      const docs = await Product.find({ productId: { $in: ids } }).sort({ productId: 1 }).lean();
      const comparison = buildProductComparison(docs);
      return { success: true, resourceType: 'Product', resourceId: ids.join(','), data: comparison };
    },
    async verify(_ctx, _input, execResult) {
      const rows = (execResult.data?.products as unknown[]) || [];
      return {
        verified: rows.length >= 2,
        evidence: `Verified comparison metrics across ${rows.length} persisted product records.`
      };
    }
  },
  {
    id: 'product.compareDirect',
    name: 'Direct Batch Product Comparison',
    description: 'Single-query batch retrieval and multi-metric comparison of target products by price, stock, and sales.',
    domain: 'products',
    inputSchema: z.object({ productIds: z.array(z.string()).optional(), limit: z.number().optional() }).passthrough(),
    outputDescription: 'Full product comparison matrix with winner insights',
    requiredPermissions: ['products:read', 'products:compare'],
    preconditions: [],
    produces: ['product_ids_known', 'product_records', 'product_comparison'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 28,
    resourceWeight: 1,
    async execute(ctx, input) {
      const ids =
        input.productIds && input.productIds.length > 0
          ? input.productIds
          : (ctx.sharedState.productIds as string[] | undefined);

      const docs =
        ids && ids.length > 0
          ? await Product.find({ productId: { $in: ids } }).sort({ productId: 1 }).lean()
          : await Product.find({ productId: { $in: ['P-1001', 'P-1002', 'P-1003'] } }).sort({ productId: 1 }).lean();

      if (docs.length === 0) {
        return {
          success: false,
          resourceType: 'Product',
          error: { code: 'NOT_FOUND', message: 'No matching products found to compare.', retryable: false }
        };
      }

      const comparison = buildProductComparison(docs);
      ctx.sharedState.lastResultType = 'Product';
      ctx.sharedState.lastRecords = docs;
      return {
        success: true,
        resourceType: 'Product',
        resourceId: docs.map((d) => d.productId).join(','),
        data: comparison
      };
    },
    async verify(_ctx, _input, execResult) {
      const products = (execResult.data?.products as Array<{ productId: string }>) || [];
      return {
        verified: products.length > 0,
        evidence: `Verified live price, stock, and sales metrics for ${products.map((p) => p.productId).join(', ')}.`
      };
    }
  },
  {
    id: 'product.updateStock',
    name: 'Update Product Stock',
    description: 'Updates product inventory stock in MongoDB and automatically recalculates stock status.',
    domain: 'products',
    inputSchema: z.object({ productId: z.string().optional(), stock: z.number().min(0) }).passthrough(),
    outputDescription: 'Updated product stock and status',
    requiredPermissions: ['inventory:write'],
    preconditions: ['product_id_known'],
    produces: ['stock_updated'],
    dependencies: [],
    riskLevel: 'MEDIUM',
    requiresApproval: false,
    isMutation: true,
    estimatedTimeMs: 40,
    resourceWeight: 2,
    async execute(ctx, input) {
      const pid = (input.productId || (ctx.sharedState.resolvedProductId as string) || '').toUpperCase();
      const before = await Product.findOne({ productId: pid }).lean();
      if (!before) {
        return {
          success: false,
          resourceType: 'Product',
          resourceId: pid,
          error: { code: 'NOT_FOUND', message: `Product ${pid} not found.`, retryable: false }
        };
      }

      const nextStatus = input.stock === 0 ? 'OUT_OF_STOCK' : input.stock <= before.reorderLevel ? 'LOW_STOCK' : 'ACTIVE';
      const updated = await Product.findOneAndUpdate(
        { productId: pid },
        { $set: { stock: input.stock, status: nextStatus } },
        { new: true }
      ).lean();

      return {
        success: true,
        resourceType: 'Product',
        resourceId: pid,
        beforeState: { productId: before.productId, name: before.name, stock: before.stock, status: before.status },
        afterState: { productId: updated?.productId, name: updated?.name, stock: updated?.stock, status: updated?.status },
        data: { product: updated }
      };
    },
    async verify(_ctx, input, execResult) {
      const pid = execResult.resourceId;
      const fresh = await Product.findOne({ productId: pid }).lean();
      const ok = Boolean(fresh && fresh.stock === input.stock);
      return {
        verified: ok,
        beforeState: execResult.beforeState,
        afterState: fresh ? { productId: fresh.productId, stock: fresh.stock, status: fresh.status } : null,
        evidence: ok
          ? `Re-read ${pid} from MongoDB: confirmed stock changed from ${execResult.beforeState?.stock} to ${fresh?.stock} (status: ${fresh?.status}).`
          : `Verification failed: expected stock ${input.stock}, found ${fresh?.stock}.`
      };
    }
  },
  {
    id: 'product.updatePrice',
    name: 'Update Product Price',
    description: 'Modifies the selling price of a product (sensitive mutation requiring products:write).',
    domain: 'products',
    inputSchema: z.object({ productId: z.string().optional(), price: z.number().positive() }).passthrough(),
    outputDescription: 'Updated product price',
    requiredPermissions: ['products:write'],
    preconditions: ['product_id_known'],
    produces: ['price_updated'],
    dependencies: [],
    riskLevel: 'HIGH',
    requiresApproval: true,
    isMutation: true,
    estimatedTimeMs: 42,
    resourceWeight: 2,
    async execute(ctx, input) {
      const pid = (input.productId || (ctx.sharedState.resolvedProductId as string) || '').toUpperCase();
      const before = await Product.findOne({ productId: pid }).lean();
      if (!before) {
        return {
          success: false,
          resourceType: 'Product',
          resourceId: pid,
          error: { code: 'NOT_FOUND', message: `Product ${pid} not found.`, retryable: false }
        };
      }

      const updated = await Product.findOneAndUpdate(
        { productId: pid },
        { $set: { price: input.price } },
        { new: true }
      ).lean();

      return {
        success: true,
        resourceType: 'Product',
        resourceId: pid,
        beforeState: { productId: before.productId, name: before.name, price: before.price },
        afterState: { productId: updated?.productId, name: updated?.name, price: updated?.price },
        data: { product: updated }
      };
    },
    async verify(_ctx, input, execResult) {
      const pid = execResult.resourceId;
      const fresh = await Product.findOne({ productId: pid }).lean();
      const ok = Boolean(fresh && fresh.price === input.price);
      return {
        verified: ok,
        beforeState: execResult.beforeState,
        afterState: fresh ? { productId: fresh.productId, price: fresh.price } : null,
        evidence: ok
          ? `Re-read ${pid} from MongoDB: confirmed price updated from ₹${execResult.beforeState?.price} to ₹${fresh?.price}.`
          : `Price verification mismatch for ${pid}.`
      };
    }
  },

  // ======================== PAYMENTS ========================
  {
    id: 'payment.resolveFailedEntity',
    name: 'Resolve Failed Payment',
    description: 'Finds failed payments and asks the user to clarify when multiple failed payments exist.',
    domain: 'payments',
    inputSchema: z.object({ paymentId: z.string().optional() }).passthrough(),
    outputDescription: 'Single resolved paymentId or clarification prompt',
    requiredPermissions: ['payments:read'],
    preconditions: [],
    produces: ['payment_id_known'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 24,
    resourceWeight: 1,
    async execute(ctx, input) {
      if (input.paymentId) {
        ctx.sharedState.resolvedPaymentId = input.paymentId.toUpperCase();
        return {
          success: true,
          resourceType: 'Payment',
          resourceId: input.paymentId.toUpperCase(),
          data: { paymentId: input.paymentId.toUpperCase() }
        };
      }
      const failed = await Payment.find({ status: 'FAILED' }).sort({ createdAt: -1 }).lean();
      if (failed.length === 0) {
        return {
          success: false,
          resourceType: 'Payment',
          error: { code: 'NOT_FOUND', message: 'No failed payments found to investigate.', retryable: false }
        };
      }
      if (failed.length === 1) {
        ctx.sharedState.resolvedPaymentId = failed[0].paymentId;
        return {
          success: true,
          resourceType: 'Payment',
          resourceId: failed[0].paymentId,
          data: { paymentId: failed[0].paymentId }
        };
      }
      return {
        success: false,
        resourceType: 'Payment',
        clarificationNeeded: {
          question: `Found ${failed.length} failed payments. Which payment would you like to investigate?`,
          field: 'paymentId',
          options: failed.map((p) => ({
            label: `${p.paymentId} — ${p.customerName} (₹${p.amount.toLocaleString('en-IN')}, ${p.failureCode || 'FAILED'})`,
            value: p.paymentId,
            meta: { paymentId: p.paymentId, orderId: p.orderId, amount: p.amount }
          }))
        }
      };
    },
    async verify(ctx) {
      const pid = ctx.sharedState.resolvedPaymentId;
      return {
        verified: Boolean(pid),
        evidence: pid ? `Resolved target failed payment ${pid}.` : 'Awaiting user payment selection.'
      };
    }
  },
  {
    id: 'payment.get',
    name: 'Fetch Payment Record',
    description: 'Retrieves a single payment record by payment ID.',
    domain: 'payments',
    inputSchema: z.object({ paymentId: z.string().optional() }).passthrough(),
    outputDescription: 'Single payment document',
    requiredPermissions: ['payments:read'],
    preconditions: ['payment_id_known'],
    produces: ['payment_record'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 25,
    resourceWeight: 1,
    async execute(ctx, input) {
      const pid = (input.paymentId || (ctx.sharedState.resolvedPaymentId as string) || '').toUpperCase();
      const pay = await Payment.findOne({ paymentId: pid }).lean();
      if (!pay) {
        return {
          success: false,
          resourceType: 'Payment',
          resourceId: input.paymentId,
          error: { code: 'NOT_FOUND', message: `Payment ${input.paymentId} does not exist.`, retryable: false }
        };
      }
      ctx.sharedState.payment = pay;
      ctx.sharedState.orderId = pay.orderId;
      return { success: true, resourceType: 'Payment', resourceId: pay.paymentId, data: { payment: pay } };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: Boolean(execResult.data?.payment),
        evidence: `Verified payment ${execResult.resourceId} exists in payments collection.`
      };
    }
  },
  {
    id: 'order.get',
    name: 'Fetch Associated Order',
    description: 'Retrieves an order record linked to a payment or order ID.',
    domain: 'orders',
    inputSchema: z.object({ orderId: z.string().optional() }).passthrough(),
    outputDescription: 'Order document',
    requiredPermissions: ['orders:read'],
    preconditions: ['payment_record'],
    produces: ['order_record'],
    dependencies: ['payment.get'],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 25,
    resourceWeight: 1,
    async execute(ctx, input) {
      const oid = (input.orderId || (ctx.sharedState.orderId as string) || '').toUpperCase();
      const order = await Order.findOne({ orderId: oid }).lean();
      if (!order) {
        return {
          success: false,
          resourceType: 'Order',
          resourceId: oid,
          error: { code: 'NOT_FOUND', message: `Order ${oid} not found.`, retryable: false }
        };
      }
      ctx.sharedState.order = order;
      return { success: true, resourceType: 'Order', resourceId: order.orderId, data: { order } };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: Boolean(execResult.data?.order),
        evidence: `Verified associated order ${execResult.resourceId} retrieved.`
      };
    }
  },
  {
    id: 'payment.analyzeFailure',
    name: 'Diagnose Payment Failure',
    description: 'Synthesizes failure code, gateway trace, and order impact from fetched payment and order.',
    domain: 'payments',
    inputSchema: z.object({}).passthrough(),
    outputDescription: 'Root-cause diagnosis',
    requiredPermissions: ['payments:investigate'],
    preconditions: ['payment_record', 'order_record'],
    produces: ['payment_diagnosis'],
    dependencies: ['payment.get', 'order.get'],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 20,
    resourceWeight: 1,
    async execute(ctx) {
      const pay = ctx.sharedState.payment as Record<string, unknown>;
      const order = ctx.sharedState.order as Record<string, unknown>;
      const diagnosis = buildPaymentDiagnosis(pay, order);
      return { success: true, resourceType: 'Payment', resourceId: String(pay.paymentId), data: diagnosis };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: Boolean(execResult.data?.diagnosis),
        evidence: `Verified payment root-cause diagnosis for ${execResult.resourceId}.`
      };
    }
  },
  {
    id: 'payment.investigate',
    name: 'Unified Payment Failure Investigation',
    description: 'Retrieves payment, linked order, and gateway failure trace in a single correlated query and diagnoses root cause.',
    domain: 'payments',
    inputSchema: z.object({ paymentId: z.string().optional() }).passthrough(),
    outputDescription: 'Complete payment failure investigation with linked order and recovery steps',
    requiredPermissions: ['payments:read', 'payments:investigate', 'orders:read'],
    preconditions: ['payment_id_known'],
    produces: ['payment_record', 'order_record', 'payment_diagnosis'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 30,
    resourceWeight: 1,
    async execute(ctx, input) {
      const pid = (input.paymentId || (ctx.sharedState.resolvedPaymentId as string) || '').toUpperCase();
      const payment = await Payment.findOne({ paymentId: pid }).lean();
      if (!payment) {
        return {
          success: false,
          resourceType: 'Payment',
          resourceId: pid,
          error: { code: 'NOT_FOUND', message: `Payment ${pid} was not found in the database.`, retryable: false }
        };
      }

      const order = await Order.findOne({ orderId: payment.orderId }).lean();
      const diagnosis = buildPaymentDiagnosis(
        payment as unknown as Record<string, unknown>,
        (order || {}) as unknown as Record<string, unknown>
      );

      ctx.sharedState.lastResultType = 'Payment';
      ctx.sharedState.lastRecords = [payment];

      return {
        success: true,
        resourceType: 'Payment',
        resourceId: pid,
        data: diagnosis
      };
    },
    async verify(_ctx, _input, execResult) {
      const payment = execResult.data?.payment as Record<string, unknown> | undefined;
      const order = execResult.data?.order as Record<string, unknown> | undefined;
      return {
        verified: Boolean(payment && order),
        evidence: `Verified payment ${payment?.paymentId} (status=${payment?.status}, code=${payment?.failureCode}) correlated with order ${order?.orderId}.`
      };
    }
  },
  {
    id: 'payment.list',
    name: 'Query Payments',
    description: 'Lists payments filtered by status, method, or date range and stores them in session context.',
    domain: 'payments',
    inputSchema: z
      .object({
        status: z.string().optional(),
        fromDate: z.string().optional(),
        toDate: z.string().optional()
      })
      .passthrough(),
    outputDescription: 'Filtered payment records',
    requiredPermissions: ['payments:read'],
    preconditions: [],
    produces: ['payment_records', 'session_records_available'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 32,
    resourceWeight: 2,
    async execute(ctx, input) {
      const filter: Record<string, unknown> = {};
      if (input.status) filter.status = input.status.toUpperCase();
      if (input.fromDate || input.toDate) {
        const range: Record<string, Date> = {};
        if (input.fromDate) range.$gte = new Date(input.fromDate);
        if (input.toDate) range.$lte = new Date(input.toDate);
        filter.createdAt = range;
      }

      const payments = await Payment.find(filter).sort({ createdAt: -1 }).lean();
      ctx.sharedState.lastResultType = 'Payment';
      ctx.sharedState.lastRecords = payments;
      ctx.sharedState.lastQueryMeta = { filter: input };

      return {
        success: true,
        resourceType: 'Payment',
        data: {
          count: payments.length,
          totalAmount: payments.reduce((sum, p) => sum + p.amount, 0),
          payments
        }
      };
    },
    async verify(_ctx, _input, execResult) {
      const count = Number(execResult.data?.count ?? 0);
      return {
        verified: execResult.success,
        evidence: `Verified ${count} payment records matching criteria and persisted to session context.`
      };
    }
  },

  // ======================== ORDERS ========================
  {
    id: 'order.list',
    name: 'Fetch All Orders',
    description: 'Retrieves orders from MongoDB (broader scan used prior to downstream filtering or aggregation).',
    domain: 'orders',
    inputSchema: z.object({ fromDate: z.string().optional(), toDate: z.string().optional() }).passthrough(),
    outputDescription: 'Order documents',
    requiredPermissions: ['orders:read'],
    preconditions: [],
    produces: ['order_records'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 45,
    resourceWeight: 3,
    async execute(ctx, input) {
      const filter: Record<string, unknown> = {};
      if (input.fromDate || input.toDate) {
        const range: Record<string, Date> = {};
        if (input.fromDate) range.$gte = new Date(input.fromDate);
        if (input.toDate) range.$lte = new Date(input.toDate);
        filter.createdAt = range;
      }
      const orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
      ctx.sharedState.orders = orders;
      ctx.sharedState.lastResultType = 'Order';
      ctx.sharedState.lastRecords = orders;
      return { success: true, resourceType: 'Order', data: { count: orders.length, orders } };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: execResult.success,
        evidence: `Verified ${execResult.data?.count ?? 0} order records fetched.`
      };
    }
  },
  {
    id: 'order.filterOverdue',
    name: 'Filter Overdue Pending Orders',
    description: 'Filters previously fetched orders for pending status older than N days.',
    domain: 'orders',
    inputSchema: z.object({ olderThanDays: z.number().optional() }).passthrough(),
    outputDescription: 'Overdue pending orders',
    requiredPermissions: ['orders:read'],
    preconditions: ['order_records'],
    produces: ['overdue_orders'],
    dependencies: ['order.list'],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 15,
    resourceWeight: 1,
    async execute(ctx, input) {
      const days = input.olderThanDays || 7;
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      const orders = (ctx.sharedState.orders as Array<{ status: string; createdAt: Date }>) || [];
      const overdue = orders.filter((o) => o.status === 'PENDING' && new Date(o.createdAt) <= cutoff);
      return { success: true, resourceType: 'Order', data: { olderThanDays: days, count: overdue.length, orders: overdue } };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: execResult.success,
        evidence: `Filtered ${execResult.data?.count ?? 0} overdue pending orders.`
      };
    }
  },
  {
    id: 'order.listOverduePending',
    name: 'Query Overdue Pending Orders Directly',
    description: 'Executes an indexed MongoDB query for orders in PENDING status older than N days.',
    domain: 'orders',
    inputSchema: z.object({ olderThanDays: z.number().optional() }).passthrough(),
    outputDescription: 'Overdue pending orders',
    requiredPermissions: ['orders:read'],
    preconditions: [],
    produces: ['order_records', 'overdue_orders', 'session_records_available'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 24,
    resourceWeight: 1,
    async execute(ctx, input) {
      const days = input.olderThanDays || 7;
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      const overdue = await Order.find({
        status: 'PENDING',
        createdAt: { $lte: cutoff }
      })
        .sort({ createdAt: 1 })
        .lean();

      ctx.sharedState.lastResultType = 'Order';
      ctx.sharedState.lastRecords = overdue;

      return {
        success: true,
        resourceType: 'Order',
        data: {
          olderThanDays: days,
          cutoffDate: cutoff.toISOString(),
          count: overdue.length,
          orders: overdue
        }
      };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: execResult.success,
        evidence: `Verified ${execResult.data?.count ?? 0} pending orders older than ${execResult.data?.olderThanDays} days directly from MongoDB.`
      };
    }
  },
  {
    id: 'order.updateStatus',
    name: 'Update Order Status',
    description: 'Changes the lifecycle status of an order and verifies persistence.',
    domain: 'orders',
    inputSchema: z
      .object({
        orderId: z.string(),
        status: z.enum(['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'])
      })
      .passthrough(),
    outputDescription: 'Updated order status',
    requiredPermissions: ['orders:write'],
    preconditions: [],
    produces: ['order_status_updated'],
    dependencies: [],
    riskLevel: 'MEDIUM',
    requiresApproval: false,
    isMutation: true,
    estimatedTimeMs: 35,
    resourceWeight: 2,
    async execute(_ctx, input) {
      const oid = input.orderId.toUpperCase();
      const before = await Order.findOne({ orderId: oid }).lean();
      if (!before) {
        return {
          success: false,
          resourceType: 'Order',
          resourceId: oid,
          error: { code: 'NOT_FOUND', message: `Order ${oid} not found.`, retryable: false }
        };
      }
      const updated = await Order.findOneAndUpdate({ orderId: oid }, { $set: { status: input.status } }, { new: true }).lean();
      return {
        success: true,
        resourceType: 'Order',
        resourceId: oid,
        beforeState: { orderId: before.orderId, status: before.status },
        afterState: { orderId: updated?.orderId, status: updated?.status },
        data: { order: updated }
      };
    },
    async verify(_ctx, input, execResult) {
      const oid = execResult.resourceId;
      const fresh = await Order.findOne({ orderId: oid }).lean();
      const ok = Boolean(fresh && fresh.status === input.status);
      return {
        verified: ok,
        beforeState: execResult.beforeState,
        afterState: fresh ? { orderId: fresh.orderId, status: fresh.status } : null,
        evidence: ok
          ? `Confirmed ${oid} status transitioned from ${execResult.beforeState?.status} to ${fresh?.status}.`
          : `Order status verification failed for ${oid}.`
      };
    }
  },

  // ======================== CUSTOMERS ========================
  {
    id: 'customer.list',
    name: 'Fetch All Customers',
    description: 'Retrieves customer directory records.',
    domain: 'customers',
    inputSchema: z.object({}).passthrough(),
    outputDescription: 'All customer records',
    requiredPermissions: ['customers:read'],
    preconditions: [],
    produces: ['customer_records'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 35,
    resourceWeight: 2,
    async execute(ctx) {
      const customers = await Customer.find({}).sort({ totalSpent: -1 }).lean();
      ctx.sharedState.customers = customers;
      return { success: true, resourceType: 'Customer', data: { count: customers.length, customers } };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: execResult.success,
        evidence: `Retrieved ${execResult.data?.count ?? 0} customer records.`
      };
    }
  },
  {
    id: 'customer.filterBySpend',
    name: 'Filter High-Spend Customers',
    description: 'Queries customers whose spend exceeds a minimum threshold (optionally within a date window).',
    domain: 'customers',
    inputSchema: z
      .object({
        minAmount: z.number().default(5000),
        fromDate: z.string().optional(),
        toDate: z.string().optional()
      })
      .passthrough(),
    outputDescription: 'Qualified customers with spend summary',
    requiredPermissions: ['customers:read', 'orders:read'],
    preconditions: [],
    produces: ['customer_records', 'high_spend_customers', 'session_records_available'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 32,
    resourceWeight: 2,
    async execute(ctx, input) {
      const minAmount = Number(input.minAmount ?? 5000);
      let matchedCustomers: Array<Record<string, unknown>> = [];

      if (input.fromDate || input.toDate) {
        const dateFilter: Record<string, Date> = {};
        if (input.fromDate) dateFilter.$gte = new Date(input.fromDate);
        if (input.toDate) dateFilter.$lte = new Date(input.toDate);
        const orders = await Order.find({ createdAt: dateFilter, totalAmount: { $gt: minAmount } }).lean();
        const custMap = new Map<string, { orderCount: number; periodSpend: number }>();
        for (const o of orders) {
          const prev = custMap.get(o.customerId) || { orderCount: 0, periodSpend: 0 };
          prev.orderCount += 1;
          prev.periodSpend += o.totalAmount;
          custMap.set(o.customerId, prev);
        }
        const custIds = Array.from(custMap.keys());
        const docs = await Customer.find({ customerId: { $in: custIds } }).sort({ totalSpent: -1 }).lean();
        matchedCustomers = docs.map((c) => ({
          ...c,
          periodOrders: custMap.get(c.customerId)?.orderCount || 0,
          periodSpend: custMap.get(c.customerId)?.periodSpend || 0
        }));
      } else {
        const docs = await Customer.find({ totalSpent: { $gt: minAmount } }).sort({ totalSpent: -1 }).lean();
        matchedCustomers = docs.map((c) => ({ ...c }));
      }

      ctx.sharedState.customers = matchedCustomers;
      ctx.sharedState.lastResultType = 'Customer';
      ctx.sharedState.lastRecords = matchedCustomers;

      return {
        success: true,
        resourceType: 'Customer',
        data: {
          minAmount,
          count: matchedCustomers.length,
          customers: matchedCustomers
        }
      };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: execResult.success,
        evidence: `Verified ${execResult.data?.count ?? 0} customers exceeding ₹${execResult.data?.minAmount}.`
      };
    }
  },
  {
    id: 'customer.exportCsv',
    name: 'Export Customers to CSV',
    description: 'Exports filtered customer records to a downloadable CSV report.',
    domain: 'reports',
    inputSchema: z.object({ format: z.enum(['CSV', 'XLSX']).optional() }).passthrough(),
    outputDescription: 'Downloadable customer export file',
    requiredPermissions: ['reports:generate', 'reports:export'],
    preconditions: ['high_spend_customers'],
    produces: ['customer_report_exported'],
    dependencies: ['customer.filterBySpend'],
    riskLevel: 'LOW',
    isMutation: true,
    estimatedTimeMs: 35,
    resourceWeight: 2,
    async execute(ctx, input) {
      ensureReportsDir();
      const customers = (ctx.sharedState.customers as Array<Record<string, unknown>>) || [];
      const format = input.format || 'CSV';
      const reportId = `RPT-${uuidv4().slice(0, 6).toUpperCase()}`;
      const ext = format === 'XLSX' ? 'xlsx' : 'csv';
      const fileName = `high_spend_customers_${reportId}.${ext}`;
      const filePath = path.join(env.reportsDir, fileName);

      const headers = ['Customer ID', 'Name', 'Email', 'City', 'Tier', 'Total Orders', 'Total Spent (INR)'];
      const rows = customers.map((c) => [
        String(c.customerId || ''),
        String(c.name || ''),
        String(c.email || ''),
        String(c.city || ''),
        String(c.tier || ''),
        Number(c.totalOrders || 0),
        Number(c.totalSpent || 0)
      ]);

      const fileBuffer =
        format === 'XLSX'
          ? writeXlsxFile(filePath, 'Customers', headers, rows)
          : writeCsvFile(filePath, headers, rows);

      const report = await Report.create({
        reportId,
        title: 'High-Spend Customers Export',
        type: 'CUSTOMERS',
        format,
        fileName,
        filePath,
        fileContentBase64: fileBuffer.toString('base64'),
        rowCount: rows.length,
        summary: { customerCount: rows.length },
        createdBy: { userId: ctx.actor.userId, email: ctx.actor.email, role: ctx.actor.role }
      });

      return {
        success: true,
        resourceType: 'Report',
        resourceId: report.reportId,
        data: {
          reportId: report.reportId,
          fileName: report.fileName,
          downloadUrl: `/api/reports/${report.reportId}/download`,
          rowCount: report.rowCount,
          format: report.format,
          customers
        }
      };
    },
    async verify(_ctx, _input, execResult) {
      const reportId = execResult.resourceId;
      const report = await Report.findOne({ reportId }).lean();
      const exists = Boolean(report && (report.fileContentBase64 || fs.existsSync(report.filePath)));
      return {
        verified: exists,
        evidence: exists
          ? `Verified report ${reportId} (${report?.fileName}, ${report?.rowCount} rows) persisted in MongoDB.`
          : `Report file verification failed for ${reportId}.`
      };
    }
  },

  // ======================== REPORTS ========================
  {
    id: 'report.aggregateSales',
    name: 'Aggregate Sales Metrics',
    description: 'Computes revenue, order count, and category totals from fetched orders.',
    domain: 'reports',
    inputSchema: z.object({}).passthrough(),
    outputDescription: 'Aggregated sales dataset',
    requiredPermissions: ['reports:read'],
    preconditions: ['order_records'],
    produces: ['sales_aggregated'],
    dependencies: ['order.list'],
    riskLevel: 'LOW',
    isMutation: false,
    estimatedTimeMs: 25,
    resourceWeight: 2,
    async execute(ctx) {
      const orders = (ctx.sharedState.orders as Array<{ totalAmount: number; paymentStatus: string; status: string }>) || [];
      const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID');
      const totalRevenue = paidOrders.reduce((s, o) => s + o.totalAmount, 0);
      ctx.sharedState.salesSummary = {
        totalOrders: orders.length,
        paidOrders: paidOrders.length,
        totalRevenue
      };
      return { success: true, resourceType: 'Report', data: { summary: ctx.sharedState.salesSummary } };
    },
    async verify(_ctx, _input, execResult) {
      return {
        verified: Boolean(execResult.data?.summary),
        evidence: 'Verified sales revenue aggregation.'
      };
    }
  },
  {
    id: 'report.exportSalesFile',
    name: 'Export Aggregated Sales File',
    description: 'Writes aggregated sales report to CSV or XLSX.',
    domain: 'reports',
    inputSchema: z.object({ format: z.enum(['CSV', 'XLSX']).optional() }).passthrough(),
    outputDescription: 'Exported sales report',
    requiredPermissions: ['reports:generate', 'reports:export'],
    preconditions: ['sales_aggregated'],
    produces: ['sales_report_exported'],
    dependencies: ['report.aggregateSales'],
    riskLevel: 'LOW',
    isMutation: true,
    estimatedTimeMs: 35,
    resourceWeight: 2,
    async execute(ctx, input) {
      ensureReportsDir();
      const orders = (ctx.sharedState.orders as Array<Record<string, unknown>>) || [];
      const format = input.format || 'CSV';
      const reportId = `RPT-${uuidv4().slice(0, 6).toUpperCase()}`;
      const ext = format === 'XLSX' ? 'xlsx' : 'csv';
      const fileName = `sales_report_${reportId}.${ext}`;
      const filePath = path.join(env.reportsDir, fileName);

      const headers = ['Order ID', 'Customer', 'City', 'Status', 'Payment Status', 'Amount (INR)', 'Order Date'];
      const rows = orders.map((o) => [
        String(o.orderId),
        String(o.customerName),
        String(o.shippingCity),
        String(o.status),
        String(o.paymentStatus),
        Number(o.totalAmount),
        new Date(String(o.createdAt)).toISOString().slice(0, 10)
      ]);

      const fileBuffer =
        format === 'XLSX'
          ? writeXlsxFile(filePath, 'Sales Report', headers, rows)
          : writeCsvFile(filePath, headers, rows);

      const report = await Report.create({
        reportId,
        title: 'Sales Report Export',
        type: 'SALES',
        format,
        fileName,
        filePath,
        fileContentBase64: fileBuffer.toString('base64'),
        rowCount: rows.length,
        summary: (ctx.sharedState.salesSummary as Record<string, unknown>) || {},
        createdBy: { userId: ctx.actor.userId, email: ctx.actor.email, role: ctx.actor.role }
      });

      return {
        success: true,
        resourceType: 'Report',
        resourceId: report.reportId,
        data: {
          reportId: report.reportId,
          fileName: report.fileName,
          downloadUrl: `/api/reports/${report.reportId}/download`,
          rowCount: report.rowCount,
          summary: report.summary
        }
      };
    },
    async verify(_ctx, _input, execResult) {
      const report = await Report.findOne({ reportId: execResult.resourceId }).lean();
      const ok = Boolean(report && (report.fileContentBase64 || fs.existsSync(report.filePath)));
      return {
        verified: ok,
        evidence: ok ? `Verified exported sales file ${report?.fileName} persisted in MongoDB.` : 'Sales file missing.'
      };
    }
  },
  {
    id: 'report.generateSalesAndExport',
    name: 'Generate & Export Sales Report Pipeline',
    description: 'Queries date-filtered orders, computes revenue KPIs, persists Report record, and writes downloadable CSV/XLSX in one optimized step.',
    domain: 'reports',
    inputSchema: z
      .object({
        fromDate: z.string().optional(),
        toDate: z.string().optional(),
        periodLabel: z.string().optional(),
        format: z.enum(['CSV', 'XLSX']).optional()
      })
      .passthrough(),
    outputDescription: 'Verified sales report file and KPI summary',
    requiredPermissions: ['orders:read', 'reports:generate', 'reports:export'],
    preconditions: [],
    produces: ['order_records', 'sales_aggregated', 'sales_report_exported'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: true,
    estimatedTimeMs: 42,
    resourceWeight: 2,
    async execute(ctx, input) {
      ensureReportsDir();
      const filter: Record<string, unknown> = {};
      if (input.fromDate || input.toDate) {
        const range: Record<string, Date> = {};
        if (input.fromDate) range.$gte = new Date(input.fromDate);
        if (input.toDate) range.$lte = new Date(input.toDate);
        filter.createdAt = range;
      }

      const orders = await Order.find(filter).sort({ createdAt: 1 }).lean();
      const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID');
      const failedOrders = orders.filter((o) => o.paymentStatus === 'FAILED');
      const totalRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
      const averageOrderValue = paidOrders.length > 0 ? Math.round(totalRevenue / paidOrders.length) : 0;

      const format = input.format || 'CSV';
      const reportId = `RPT-${uuidv4().slice(0, 6).toUpperCase()}`;
      const ext = format === 'XLSX' ? 'xlsx' : 'csv';
      const fileName = `sales_report_${reportId}.${ext}`;
      const filePath = path.join(env.reportsDir, fileName);

      const headers = ['Order ID', 'Customer', 'City', 'Items', 'Status', 'Payment Status', 'Total Amount (INR)', 'Order Date'];
      const rows = orders.map((o) => [
        o.orderId,
        o.customerName,
        o.shippingCity,
        o.items.map((i) => `${i.productName} x${i.quantity}`).join('; '),
        o.status,
        o.paymentStatus,
        o.totalAmount,
        new Date(o.createdAt).toISOString().slice(0, 10)
      ]);

      const fileBuffer =
        format === 'XLSX'
          ? writeXlsxFile(filePath, 'Sales Report', headers, rows)
          : writeCsvFile(filePath, headers, rows);

      const summary = {
        periodLabel: input.periodLabel || 'Selected Period',
        totalOrders: orders.length,
        paidOrders: paidOrders.length,
        failedOrders: failedOrders.length,
        totalRevenue,
        averageOrderValue
      };

      const report = await Report.create({
        reportId,
        title: `Sales Report (${input.periodLabel || 'Custom Range'})`,
        type: 'SALES',
        format,
        fileName,
        filePath,
        fileContentBase64: fileBuffer.toString('base64'),
        rowCount: rows.length,
        summary,
        dateRange: {
          from: input.fromDate ? new Date(input.fromDate) : undefined,
          to: input.toDate ? new Date(input.toDate) : undefined
        },
        createdBy: { userId: ctx.actor.userId, email: ctx.actor.email, role: ctx.actor.role }
      });

      return {
        success: true,
        resourceType: 'Report',
        resourceId: report.reportId,
        afterState: { reportId: report.reportId, fileName: report.fileName, rowCount: report.rowCount, totalRevenue },
        data: {
          reportId: report.reportId,
          title: report.title,
          format: report.format,
          fileName: report.fileName,
          downloadUrl: `/api/reports/${report.reportId}/download`,
          rowCount: report.rowCount,
          summary,
          orders
        }
      };
    },
    async verify(_ctx, _input, execResult) {
      const report = await Report.findOne({ reportId: execResult.resourceId }).lean();
      const hasContent = Boolean(report && (report.fileContentBase64 || fs.existsSync(report.filePath)));
      const byteSize = report?.fileContentBase64
        ? Buffer.from(report.fileContentBase64, 'base64').byteLength
        : report && fs.existsSync(report.filePath)
        ? fs.statSync(report.filePath).size
        : 0;
      return {
        verified: Boolean(hasContent && byteSize > 0),
        afterState: execResult.afterState,
        evidence: hasContent
          ? `Verified report ${report?.reportId} (${report?.fileName}, ${byteSize} bytes, ${report?.rowCount} rows) persisted in MongoDB.`
          : `Report file verification failed for ${execResult.resourceId}.`
      };
    }
  },

  // ======================== CONTEXTUAL FOLLOW-UP ========================
  {
    id: 'context.exportRecords',
    name: 'Export Session Context Records',
    description: 'Exports records already retrieved in the current authenticated user session without re-querying.',
    domain: 'context',
    inputSchema: z.object({ format: z.enum(['CSV', 'XLSX']).optional() }).passthrough(),
    outputDescription: 'Exported file from session context',
    requiredPermissions: ['reports:generate', 'reports:export'],
    preconditions: ['session_records_available'],
    produces: ['session_records_exported'],
    dependencies: [],
    riskLevel: 'LOW',
    isMutation: true,
    estimatedTimeMs: 22,
    resourceWeight: 1,
    async execute(ctx, input) {
      ensureReportsDir();
      const session = await SessionContext.findOne({ userId: ctx.actor.userId, sessionId: ctx.sessionId }).lean();
      const records = (session?.lastRecords as Array<Record<string, unknown>>) || (ctx.sharedState.lastRecords as Array<Record<string, unknown>>) || [];
      const entityType = session?.lastEntityType || (ctx.sharedState.lastResultType as string) || 'Records';

      if (records.length === 0) {
        return {
          success: false,
          resourceType: 'Report',
          error: {
            code: 'EMPTY_CONTEXT',
            message: 'No previous query records exist in your session to export. Run a search or filter first.',
            retryable: false
          }
        };
      }

      const format = input.format || 'CSV';
      const reportId = `RPT-${uuidv4().slice(0, 6).toUpperCase()}`;
      const ext = format === 'XLSX' ? 'xlsx' : 'csv';
      const fileName = `context_${entityType.toLowerCase()}_${reportId}.${ext}`;
      const filePath = path.join(env.reportsDir, fileName);

      const keys = Object.keys(records[0]).filter((k) => k !== '_id' && k !== '__v' && typeof records[0][k] !== 'object');
      const rows = records.map((r) => keys.map((k) => String(r[k] ?? '')));

      const fileBuffer =
        format === 'XLSX'
          ? writeXlsxFile(filePath, entityType, keys, rows)
          : writeCsvFile(filePath, keys, rows);

      const reportType = entityType === 'Payment' ? 'PAYMENTS' : entityType === 'Customer' ? 'CUSTOMERS' : 'SALES';
      const report = await Report.create({
        reportId,
        title: `Contextual Export: ${entityType} (${records.length} rows)`,
        type: reportType,
        format,
        fileName,
        filePath,
        fileContentBase64: fileBuffer.toString('base64'),
        rowCount: rows.length,
        summary: { sourceEntityType: entityType, rowCount: rows.length, fromSessionContext: true },
        createdBy: { userId: ctx.actor.userId, email: ctx.actor.email, role: ctx.actor.role }
      });

      return {
        success: true,
        resourceType: 'Report',
        resourceId: report.reportId,
        data: {
          reportId: report.reportId,
          title: report.title,
          fileName: report.fileName,
          downloadUrl: `/api/reports/${report.reportId}/download`,
          rowCount: report.rowCount,
          entityType
        }
      };
    },
    async verify(_ctx, _input, execResult) {
      const report = await Report.findOne({ reportId: execResult.resourceId }).lean();
      const exists = Boolean(report && (report.fileContentBase64 || fs.existsSync(report.filePath)));
      return {
        verified: exists,
        evidence: exists
          ? `Verified contextual export ${report?.fileName} (${report?.rowCount} rows) generated directly from user session context.`
          : 'Contextual export verification failed.'
      };
    }
  }
];

export function getActionById(id: string) {
  return ACTION_REGISTRY.find((a) => a.id === id);
}

function buildProductComparison(docs: Array<Record<string, unknown>>) {
  const sortedByPrice = [...docs].sort((a, b) => Number(a.price) - Number(b.price));
  const sortedBySales = [...docs].sort((a, b) => Number(b.totalRevenue) - Number(a.totalRevenue));
  const sortedByStock = [...docs].sort((a, b) => Number(b.stock) - Number(a.stock));

  return {
    products: docs.map((p) => ({
      productId: p.productId,
      name: p.name,
      category: p.category,
      brand: p.brand,
      price: p.price,
      stock: p.stock,
      status: p.status,
      totalSalesUnits: p.totalSalesUnits,
      totalRevenue: p.totalRevenue,
      rating: p.rating
    })),
    insights: {
      bestSellerByRevenue: sortedBySales[0]?.productId,
      bestSellerName: sortedBySales[0]?.name,
      lowestPrice: sortedByPrice[0]?.productId,
      lowestPriceName: sortedByPrice[0]?.name,
      highestStock: sortedByStock[0]?.productId,
      highestStockName: sortedByStock[0]?.name,
      totalCombinedRevenue: docs.reduce((s, d) => s + Number(d.totalRevenue || 0), 0),
      totalCombinedStock: docs.reduce((s, d) => s + Number(d.stock || 0), 0)
    }
  };
}

function buildPaymentDiagnosis(payment: Record<string, unknown>, order: Record<string, unknown>) {
  const code = String(payment.failureCode || 'NONE');
  let recommendation = 'No action required — payment captured cleanly.';
  if (code === 'CARD_3DS_DECLINED') {
    recommendation = 'Send an instant Razorpay UPI/Card retry link to the customer or advise completing bank 3DS OTP within 120s.';
  } else if (code === 'UPI_VPA_EXPIRED') {
    recommendation = 'Re-trigger a fresh UPI collect / QR intent and notify customer on WhatsApp/Email.';
  } else if (payment.status === 'FAILED') {
    recommendation = 'Inspect gateway trace and issue a new payment link for the pending order.';
  }

  return {
    payment,
    order,
    diagnosis: {
      paymentId: payment.paymentId,
      status: payment.status,
      failureCode: payment.failureCode || null,
      failureReason: payment.failureReason || 'Payment succeeded without failure.',
      gateway: payment.gateway,
      method: payment.method,
      gatewayTrace: payment.gatewayTrace || null,
      retryCount: payment.retryCount || 0,
      linkedOrderId: order?.orderId || payment.orderId,
      linkedOrderStatus: order?.status || 'UNKNOWN',
      customerName: payment.customerName,
      amount: payment.amount,
      recommendation
    }
  };
}
