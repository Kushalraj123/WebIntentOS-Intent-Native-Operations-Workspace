import fs from 'fs';
import { Router } from 'express';
import { z } from 'zod';
import { Report } from '../models/Report.js';
import { authenticate, requirePermissions } from '../security/authMiddleware.js';
import { getActionById } from '../engine/registry.js';
import { recordAuditLog } from '../security/auditService.js';

export const reportsRouter = Router();
reportsRouter.use(authenticate);

reportsRouter.get('/', requirePermissions('reports:read'), async (_req, res) => {
  const items = await Report.find({}).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ items });
});

reportsRouter.post('/generate', requirePermissions('reports:generate', 'reports:export'), async (req, res) => {
  const schema = z.object({
    type: z.enum(['SALES', 'CUSTOMERS']).default('SALES'),
    format: z.enum(['CSV', 'XLSX']).default('CSV'),
    fromDate: z.string().optional(),
    toDate: z.string().optional(),
    periodLabel: z.string().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid report request.' });
    return;
  }

  const action = getActionById('report.generateSalesAndExport');
  if (!action) {
    res.status(500).json({ error: 'Report generator action unavailable.' });
    return;
  }

  const ctx = {
    actor: req.actor!,
    sessionId: 'manual-ui',
    workflowId: 'MANUAL-REPORT',
    sharedState: {}
  };

  const result = await action.execute(ctx, parsed.data);
  if (!result.success) {
    res.status(500).json({ error: result.error?.message || 'Report generation failed.' });
    return;
  }

  await recordAuditLog({
    actorId: req.actor!.userId,
    actorEmail: req.actor!.email,
    actorRole: req.actor!.role,
    actionId: 'api.report.generate',
    resourceType: 'Report',
    resourceId: result.resourceId || null,
    status: 'VERIFIED',
    afterState: result.afterState || null,
    verificationPassed: true,
    ipAddress: req.actor!.ipAddress,
    message: `Generated ${parsed.data.format} report ${result.resourceId}.`
  });

  res.status(201).json(result.data);
});

reportsRouter.get('/:reportId/download', requirePermissions('reports:read'), async (req, res) => {
  const report = await Report.findOne({ reportId: String(req.params.reportId).toUpperCase() }).lean();
  if (!report) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  if (fs.existsSync(report.filePath)) {
    res.download(report.filePath, report.fileName);
    return;
  }
  if (report.fileContentBase64) {
    const buffer = Buffer.from(report.fileContentBase64, 'base64');
    const mime =
      report.format === 'XLSX'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv; charset=utf-8';
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `attachment; filename="${report.fileName}"`);
    res.send(buffer);
    return;
  }
  res.status(404).json({ error: 'Report file content not available.' });
});
