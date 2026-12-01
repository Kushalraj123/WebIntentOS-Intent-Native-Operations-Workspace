import mongoose, { Schema, Document } from 'mongoose';

export type AuditStatus =
  | 'SUCCESS'
  | 'BLOCKED'
  | 'FAILED'
  | 'VERIFIED'
  | 'CLARIFICATION_REQUESTED'
  | 'APPROVAL_REQUESTED';

export interface IAuditLog extends Document {
  auditId: string;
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
  ipAddress: string;
  message: string;
  timestamp: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    auditId: { type: String, required: true, unique: true, index: true },
    workflowId: { type: String, default: null, index: true },
    actorId: { type: String, required: true, index: true },
    actorEmail: { type: String, required: true },
    actorRole: { type: String, required: true },
    actionId: { type: String, required: true, index: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String, default: null },
    status: {
      type: String,
      enum: ['SUCCESS', 'BLOCKED', 'FAILED', 'VERIFIED', 'CLARIFICATION_REQUESTED', 'APPROVAL_REQUESTED'],
      required: true,
      index: true
    },
    beforeState: { type: Schema.Types.Mixed, default: null },
    afterState: { type: Schema.Types.Mixed, default: null },
    verificationPassed: { type: Boolean, default: null },
    idempotencyKey: { type: String, default: null, index: true },
    ipAddress: { type: String, default: '127.0.0.1' },
    message: { type: String, required: true },
    timestamp: { type: Date, default: Date.now, index: true }
  },
  { timestamps: false }
);

export const AuditLog = mongoose.model<IAuditLog>('AuditLog', AuditLogSchema);
