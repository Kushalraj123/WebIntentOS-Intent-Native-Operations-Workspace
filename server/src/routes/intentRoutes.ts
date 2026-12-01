import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requirePermissions } from '../security/authMiddleware.js';
import { executeIntentCommand, resolveWorkflowApproval, resumeWorkflowClarification } from '../engine/executor.js';
import { ACTION_REGISTRY } from '../engine/registry.js';
import { SessionContext } from '../models/SessionContext.js';

export const intentRouter = Router();

intentRouter.use(authenticate);

const ExecuteIntentSchema = z.object({
  request: z.string().min(2).max(1000),
  sessionId: z.string().min(1).max(100).default('default-session'),
  idempotencyKey: z.string().max(120).optional()
});

intentRouter.post('/execute', requirePermissions('workflows:execute'), async (req, res) => {
  const parsed = ExecuteIntentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid intent request payload.', details: parsed.error.issues });
    return;
  }

  const headerKey = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : undefined;
  const idempotencyKey = parsed.data.idempotencyKey || headerKey;

  const result = await executeIntentCommand({
    request: parsed.data.request,
    actor: req.actor!,
    sessionId: parsed.data.sessionId,
    idempotencyKey
  });

  res.json(result);
});

const ClarifySchema = z.object({
  selectedValue: z.string().min(1)
});

intentRouter.post('/:workflowId/clarify', requirePermissions('workflows:execute'), async (req, res) => {
  const parsed = ClarifySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'selectedValue is required.' });
    return;
  }

  try {
    const result = await resumeWorkflowClarification({
      workflowId: String(req.params.workflowId),
      actor: req.actor!,
      selectedValue: parsed.data.selectedValue
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to clarify workflow.' });
  }
});

const ApprovalSchema = z.object({
  approved: z.boolean()
});

intentRouter.post('/:workflowId/approve', requirePermissions('workflows:approve'), async (req, res) => {
  const parsed = ApprovalSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'approved boolean is required.' });
    return;
  }

  try {
    const result = await resolveWorkflowApproval({
      workflowId: String(req.params.workflowId),
      actor: req.actor!,
      approved: parsed.data.approved
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to process approval.' });
  }
});

intentRouter.get('/actions', requirePermissions('workflows:read'), (_req, res) => {
  res.json({
    count: ACTION_REGISTRY.length,
    actions: ACTION_REGISTRY.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      domain: a.domain,
      requiredPermissions: a.requiredPermissions,
      preconditions: a.preconditions,
      produces: a.produces,
      dependencies: a.dependencies,
      riskLevel: a.riskLevel,
      requiresApproval: Boolean(a.requiresApproval),
      isMutation: a.isMutation,
      estimatedTimeMs: a.estimatedTimeMs,
      resourceWeight: a.resourceWeight
    }))
  });
});

intentRouter.get('/session/:sessionId', requirePermissions('workflows:read'), async (req, res) => {
  const ctx = await SessionContext.findOne({
    userId: req.actor!.userId,
    sessionId: req.params.sessionId
  }).lean();
  res.json({ session: ctx || null });
});
