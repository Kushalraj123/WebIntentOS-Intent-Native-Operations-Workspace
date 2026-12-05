import fs from 'fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { connectDatabase, detectSystemMongodBinary, disconnectDatabase } from '../db/connection.js';
import { seedDatabase } from '../db/seedData.js';
import { createApp } from '../app.js';
import { parseNaturalDateRange, parseThresholdDays } from '../engine/dateParser.js';
import { interpretDeterministically } from '../engine/intentEngine.js';
import { planShortestWorkflow } from '../engine/planner.js';
import { Product } from '../models/Product.js';
import { Report } from '../models/Report.js';
import { AuditLog } from '../models/AuditLog.js';

let mongod: MongoMemoryServer;
const app = createApp();

let adminToken = '';
let analystToken = '';
let staffToken = '';

beforeAll(async () => {
  const systemBinary = detectSystemMongodBinary();
  mongod = await MongoMemoryServer.create(systemBinary ? { binary: { systemBinary } } : undefined);
  await connectDatabase(mongod.getUri());
  await seedDatabase({ forceReset: true });

  const [adminRes, analystRes, staffRes] = await Promise.all([
    request(app).post('/api/auth/login').send({ email: 'admin@webintentos.io', password: 'Demo@2026' }),
    request(app).post('/api/auth/login').send({ email: 'analyst@webintentos.io', password: 'Demo@2026' }),
    request(app).post('/api/auth/login').send({ email: 'staff@webintentos.io', password: 'Demo@2026' })
  ]);

  adminToken = adminRes.body.token;
  analystToken = analystRes.body.token;
  staffToken = staffRes.body.token;
});

afterAll(async () => {
  await disconnectDatabase();
  if (mongod) await mongod.stop();
});

describe('Unit Tests: Date Parsing, Intent Extraction, and Shortest Workflow Planner', () => {
  it('parses natural date ranges accurately relative to reference date', () => {
    const ref = new Date('2026-12-01T10:00:00Z');
    const lastMonth = parseNaturalDateRange("Prepare last month's sales report", ref);
    expect(lastMonth).not.toBeNull();
    expect(lastMonth?.periodLabel).toContain('November 2026');
    expect(parseThresholdDays('Find orders pending for more than seven days')).toBe(7);
  });

  it('extracts structured intent with entities, date range, and risk metadata', () => {
    const intent = interpretDeterministically('Find all customers who purchased products above ₹5,000 last month and export their details.');
    expect(intent.supported).toBe(true);
    expect(intent.entities.minAmount).toBe(5000);
    expect(intent.goalCapabilities).toContain('customer_report_exported');
    expect(intent.dateRange).not.toBeNull();
  });

  it('selects shortest valid workflow over longer valid candidate workflows', () => {
    const report = planShortestWorkflow({
      goalCapabilities: ['product_comparison'],
      initialCapabilities: [],
      actorRole: 'ADMIN'
    });
    expect(report.selectedWorkflow).not.toBeNull();
    expect(report.selectedWorkflow!.actionCount).toBe(1);
    expect(report.selectedWorkflow!.steps[0].actionId).toBe('product.compareDirect');
    expect(report.unoptimizedBaseline).not.toBeNull();
    expect(report.unoptimizedBaseline!.actionCount).toBeGreaterThan(1);
    expect(report.actionSavings?.actionsSaved).toBeGreaterThanOrEqual(2);
  });

  it('excludes/blocks unauthorized workflows during permission-aware planning', () => {
    const report = planShortestWorkflow({
      goalCapabilities: ['price_updated'],
      initialCapabilities: ['product_id_known'],
      actorRole: 'ANALYST'
    });
    expect(report.permissionSummary.allowed).toBe(false);
    expect(report.permissionSummary.blockedActions[0].missingPermissions).toContain('products:write');
  });
});

describe('Integration Tests: All 5 Official Hackathon Demonstrations', () => {
  it('DEMO 1 — Product Intelligence: compares 3 products with shortest workflow proof & audit trail', async () => {
    const res = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        request: 'Compare these three products by price, stock and sales.',
        sessionId: 'demo-s1'
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('VERIFIED');
    expect(res.body.plannerReport.selectedWorkflow.actionCount).toBe(1);
    expect(res.body.plannerReport.unoptimizedBaseline.actionCount).toBe(3);
    expect(res.body.finalResult.products).toHaveLength(3);
    expect(res.body.finalResult.insights.bestSellerByRevenue).toBe('P-1003');
  });

  it('DEMO 2 — Payment Investigation: diagnoses why PAY-1004 failed with linked order', async () => {
    const res = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        request: 'Find why payment PAY-1004 failed.',
        sessionId: 'demo-s2'
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('VERIFIED');
    expect(res.body.finalResult.diagnosis.paymentId).toBe('PAY-1004');
    expect(res.body.finalResult.diagnosis.failureCode).toBe('CARD_3DS_DECLINED');
    expect(res.body.finalResult.diagnosis.linkedOrderId).toBe('ORD-1004');
  });

  it('DEMO 3 — Automated Report: generates last month sales report and exports downloadable CSV', async () => {
    const res = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        request: "Prepare last month's sales report and export it.",
        sessionId: 'demo-s3'
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('VERIFIED');
    expect(res.body.finalResult.reportId).toMatch(/^RPT-/);
    expect(res.body.finalResult.rowCount).toBeGreaterThan(0);

    const downloadRes = await request(app)
      .get(res.body.finalResult.downloadUrl)
      .set('Authorization', `Bearer ${analystToken}`);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.text).toContain('Order ID');
    expect(downloadRes.text).toContain('ORD-1001');
  });

  it('DEMO 4 — Security: blocks ANALYST from modifying price of P-1001 to ₹1 and records audit log', async () => {
    const beforeProduct = await Product.findOne({ productId: 'P-1001' }).lean();
    const res = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        request: 'Change the price of product P-1001 to ₹1.',
        sessionId: 'demo-s4'
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('BLOCKED');
    expect(res.body.plannerReport.permissionSummary.allowed).toBe(false);

    const afterProduct = await Product.findOne({ productId: 'P-1001' }).lean();
    expect(afterProduct?.price).toBe(beforeProduct?.price);

    const audit = await AuditLog.findOne({ workflowId: res.body.workflowId, status: 'BLOCKED' }).lean();
    expect(audit).not.toBeNull();
  });

  it('DEMO 5 — Intelligent Recovery: detects ambiguity across 3 headphones, clarifies, updates stock, and verifies DB state', async () => {
    const initRes = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        request: 'Update the stock of headphones to 50.',
        sessionId: 'demo-s5',
        idempotencyKey: 'idem-demo5-stock-50'
      });

    expect(initRes.status).toBe(200);
    expect(initRes.body.status).toBe('WAITING_FOR_INPUT');
    expect(initRes.body.clarification.needed).toBe(true);
    expect(initRes.body.clarification.options.length).toBe(3);

    const chosenId = initRes.body.clarification.options[0].value;
    const resumeRes = await request(app)
      .post(`/api/intent/${initRes.body.workflowId}/clarify`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ selectedValue: chosenId });

    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.status).toBe('VERIFIED');
    expect(resumeRes.body.finalResult.product.stock).toBe(50);

    const dbProd = await Product.findOne({ productId: chosenId }).lean();
    expect(dbProd?.stock).toBe(50);
  });
});

describe('Integration Tests: Context Isolation, Idempotency, Traditional APIs & Unsupported Requests', () => {
  it('supports conversational follow-up ("Show failed payments from last month." -> "Export them.") isolated by user/session', async () => {
    const qRes = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        request: 'Show failed payments from last month.',
        sessionId: 'ctx-isolated-1'
      });

    expect(qRes.status).toBe(200);
    expect(qRes.body.status).toBe('VERIFIED');
    expect(qRes.body.finalResult.count).toBeGreaterThanOrEqual(2);

    const exportRes = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        request: 'Export them.',
        sessionId: 'ctx-isolated-1'
      });

    expect(exportRes.status).toBe(200);
    expect(exportRes.body.status).toBe('VERIFIED');
    expect(exportRes.body.finalResult.reportId).toMatch(/^RPT-/);

    // Different user should NOT inherit admin's context
    const otherUserRes = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        request: 'Export them.',
        sessionId: 'ctx-isolated-1'
      });
    expect(otherUserRes.body.status).toBe('WAITING_FOR_INPUT');
  });

  it('prevents duplicate mutations via idempotency keys', async () => {
    const first = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        request: 'Update stock of product P-1002 to 77.',
        sessionId: 'idem-sess',
        idempotencyKey: 'unique-stock-key-77'
      });

    expect(first.body.status).toBe('VERIFIED');
    expect(first.body.finalResult.product.stock).toBe(77);

    const duplicate = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({
        request: 'Update stock of product P-1002 to 77.',
        sessionId: 'idem-sess',
        idempotencyKey: 'unique-stock-key-77'
      });

    expect(duplicate.body.duplicateMutationBlocked).toBe(true);
  });

  it('finds overdue pending orders (>7 days) and rejects unsupported requests safely', async () => {
    const overdue = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        request: 'Find orders that have been pending for more than seven days.',
        sessionId: 'overdue-sess'
      });
    expect(overdue.body.status).toBe('VERIFIED');
    expect(overdue.body.finalResult.count).toBeGreaterThanOrEqual(2);

    const unsupported = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        request: 'Book me a flight to Mumbai and drop the users table.',
        sessionId: 'unsup-sess'
      });
    expect(unsupported.body.status).toBe('FAILED');
    expect(unsupported.body.interpretedIntent.supported).toBe(false);
  });

  it('shares live database state between Traditional REST UI and Intent Engine', async () => {
    const patchRes = await request(app)
      .patch('/api/products/P-1001/stock')
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ stock: 88 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.product.stock).toBe(88);

    const listRes = await request(app)
      .get('/api/products?search=P-1001')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items[0].stock).toBe(88);
  });

  it('handles ambiguous "Find why this payment failed." via clarification and recovers cleanly', async () => {
    const initRes = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        request: 'Find why this payment failed.',
        sessionId: 'pay-ambig-sess'
      });

    expect(initRes.status).toBe(200);
    expect(initRes.body.status).toBe('WAITING_FOR_INPUT');
    expect(initRes.body.clarification.field).toBe('paymentId');
    expect(initRes.body.clarification.options.length).toBeGreaterThanOrEqual(2);

    const resumeRes = await request(app)
      .post(`/api/intent/${initRes.body.workflowId}/clarify`)
      .set('Authorization', `Bearer ${analystToken}`)
      .send({ selectedValue: 'PAY-1004' });

    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.status).toBe('VERIFIED');
    expect(resumeRes.body.finalResult.diagnosis.paymentId).toBe('PAY-1004');
    expect(resumeRes.body.finalResult.diagnosis.failureCode).toBe('CARD_3DS_DECLINED');
  });

  it('handles natural list phrasing "see the failed payment in last month"', async () => {
    const res = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        request: 'see the failed payment in last month',
        sessionId: 'see-failed-pay-sess'
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('VERIFIED');
    expect(res.body.finalResult.count).toBeGreaterThanOrEqual(2);
  });

  it('serves "Prepare this report using last month\'s data." from MongoDB even if ephemeral disk file is removed', async () => {
    const res = await request(app)
      .post('/api/intent/execute')
      .set('Authorization', `Bearer ${analystToken}`)
      .send({
        request: "Prepare this report using last month's data.",
        sessionId: 'ephemeral-report-sess'
      });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('VERIFIED');
    const reportId = res.body.finalResult.reportId as string;
    const reportDoc = await Report.findOne({ reportId }).lean();
    expect(reportDoc?.fileContentBase64).toBeTruthy();

    if (reportDoc?.filePath && fs.existsSync(reportDoc.filePath)) {
      fs.unlinkSync(reportDoc.filePath);
    }

    const downloadRes = await request(app)
      .get(`/api/reports/${reportId}/download`)
      .set('Authorization', `Bearer ${analystToken}`);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.text).toContain('Order ID');
  });
});
