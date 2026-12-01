import { AuditLog } from '../models/AuditLog.js';

interface IdempotencyEntry {
  workflowId?: string;
  response: unknown;
  createdAt: number;
}

const memoryIdempotencyCache = new Map<string, IdempotencyEntry>();
const TTL_MS = 1000 * 60 * 15; // 15 minutes

export async function checkIdempotency(
  userId: string,
  key?: string
): Promise<{ isDuplicate: boolean; previousResponse?: unknown; workflowId?: string }> {
  if (!key || !key.trim()) {
    return { isDuplicate: false };
  }

  const scopedKey = `${userId}:${key.trim()}`;
  const cached = memoryIdempotencyCache.get(scopedKey);
  if (cached && Date.now() - cached.createdAt < TTL_MS) {
    return { isDuplicate: true, previousResponse: cached.response, workflowId: cached.workflowId };
  }

  // Also check AuditLog for persisted idempotency keys on completed mutations
  const persisted = await AuditLog.findOne({
    actorId: userId,
    idempotencyKey: key.trim(),
    status: { $in: ['VERIFIED', 'SUCCESS'] }
  }).lean();

  if (persisted) {
    return {
      isDuplicate: true,
      workflowId: persisted.workflowId || undefined,
      previousResponse: {
        duplicateMutationBlocked: true,
        idempotencyKey: key.trim(),
        originalAuditId: persisted.auditId,
        originalWorkflowId: persisted.workflowId,
        message: 'Duplicate mutation prevented via idempotency protection.'
      }
    };
  }

  return { isDuplicate: false };
}

export function storeIdempotencyResponse(userId: string, key: string | undefined, response: unknown, workflowId?: string): void {
  if (!key || !key.trim()) return;
  const scopedKey = `${userId}:${key.trim()}`;
  memoryIdempotencyCache.set(scopedKey, {
    workflowId,
    response,
    createdAt: Date.now()
  });
}
