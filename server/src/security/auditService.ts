import { v4 as uuidv4 } from 'uuid';
import { AuditLog, AuditStatus } from '../models/AuditLog.js';

export interface AuditInput {
  workflowId?: string | null;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  actionId: string;
  resourceType: string;
  resourceId?: string | null;
  status: AuditStatus;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  verificationPassed?: boolean | null;
  idempotencyKey?: string | null;
  ipAddress?: string;
  message: string;
}

export async function recordAuditLog(input: AuditInput) {
  return AuditLog.create({
    auditId: `AUD-${uuidv4().slice(0, 8).toUpperCase()}`,
    workflowId: input.workflowId ?? null,
    actorId: input.actorId,
    actorEmail: input.actorEmail,
    actorRole: input.actorRole,
    actionId: input.actionId,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    status: input.status,
    beforeState: input.beforeState ?? null,
    afterState: input.afterState ?? null,
    verificationPassed: input.verificationPassed ?? null,
    idempotencyKey: input.idempotencyKey ?? null,
    ipAddress: input.ipAddress || '127.0.0.1',
    message: input.message,
    timestamp: new Date()
  });
}
