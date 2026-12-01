import { Router } from 'express';
import { Product } from '../models/Product.js';
import { Order } from '../models/Order.js';
import { Payment } from '../models/Payment.js';
import { Customer } from '../models/Customer.js';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { AuditLog } from '../models/AuditLog.js';
import { authenticate, requirePermissions } from '../security/authMiddleware.js';

export const analyticsRouter = Router();
analyticsRouter.use(authenticate);

analyticsRouter.get('/overview', requirePermissions('analytics:read'), async (_req, res) => {
  const [products, orders, payments, customers, workflows, recentAudits] = await Promise.all([
    Product.find({}).lean(),
    Order.find({}).sort({ createdAt: 1 }).lean(),
    Payment.find({}).lean(),
    Customer.find({}).lean(),
    WorkflowRun.find({}).sort({ createdAt: -1 }).limit(30).lean(),
    AuditLog.find({}).sort({ timestamp: -1 }).limit(8).lean()
  ]);

  const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID');
  const totalRevenue = paidOrders.reduce((s, o) => s + o.totalAmount, 0);
  const failedPayments = payments.filter((p) => p.status === 'FAILED');
  const lowStockProducts = products.filter((p) => p.stock <= p.reorderLevel);
  const pendingOrders = orders.filter((o) => o.status === 'PENDING');

  // Revenue by Category
  const categoryMap = new Map<string, { category: string; revenue: number; units: number }>();
  for (const p of products) {
    const entry = categoryMap.get(p.category) || { category: p.category, revenue: 0, units: 0 };
    entry.revenue += p.totalRevenue;
    entry.units += p.totalSalesUnits;
    categoryMap.set(p.category, entry);
  }

  // Monthly Revenue Series from actual Orders
  const monthMap = new Map<string, { month: string; revenue: number; orders: number }>();
  for (const o of orders) {
    const d = new Date(o.createdAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
    const entry = monthMap.get(key) || { month: label, revenue: 0, orders: 0 };
    if (o.paymentStatus === 'PAID') entry.revenue += o.totalAmount;
    entry.orders += 1;
    monthMap.set(key, entry);
  }

  // Payment method distribution
  const methodMap = new Map<string, { method: string; count: number; amount: number }>();
  for (const p of payments) {
    const entry = methodMap.get(p.method) || { method: p.method, count: 0, amount: 0 };
    entry.count += 1;
    entry.amount += p.amount;
    methodMap.set(p.method, entry);
  }

  // Workflow optimization efficiency stats
  const optimizedRuns = workflows.filter((w) => (w.plannerReport as Record<string, unknown>)?.selectedWorkflow);
  const totalActionsSaved = optimizedRuns.reduce((sum, w) => {
    const savings = (w.plannerReport as { actionSavings?: { actionsSaved?: number } })?.actionSavings;
    return sum + (savings?.actionsSaved || 0);
  }, 0);

  res.json({
    kpis: {
      totalRevenue,
      totalOrders: orders.length,
      pendingOrdersCount: pendingOrders.length,
      totalCustomers: customers.length,
      totalProducts: products.length,
      lowStockCount: lowStockProducts.length,
      failedPaymentsCount: failedPayments.length,
      paymentSuccessRate: payments.length > 0 ? Math.round(((payments.length - failedPayments.length) / payments.length) * 100) : 100,
      workflowsExecuted: workflows.length,
      totalActionsSaved
    },
    charts: {
      revenueByCategory: Array.from(categoryMap.values()),
      monthlyRevenue: Array.from(monthMap.values()),
      paymentMethods: Array.from(methodMap.values()),
      topProducts: [...products].sort((a, b) => b.totalRevenue - a.totalRevenue).slice(0, 5)
    },
    recentWorkflows: workflows.slice(0, 5),
    recentAudits
  });
});
