import mongoose, { Schema, Document } from 'mongoose';

export interface ISessionContext extends Document {
  userId: string;
  sessionId: string;
  lastEntityType?: string;
  lastEntityIds: string[];
  lastRecords: Array<Record<string, unknown>>;
  lastQueryMeta?: Record<string, unknown>;
  lastWorkflowId?: string;
  history: Array<{
    request: string;
    goal: string;
    workflowId: string;
    timestamp: Date;
  }>;
  updatedAt: Date;
}

const SessionContextSchema = new Schema<ISessionContext>(
  {
    userId: { type: String, required: true, index: true },
    sessionId: { type: String, required: true, index: true },
    lastEntityType: { type: String },
    lastEntityIds: { type: [String], default: [] },
    lastRecords: { type: Schema.Types.Mixed, default: [] },
    lastQueryMeta: { type: Schema.Types.Mixed },
    lastWorkflowId: { type: String },
    history: { type: Schema.Types.Mixed, default: [] }
  },
  { timestamps: true }
);

SessionContextSchema.index({ userId: 1, sessionId: 1 }, { unique: true });

export const SessionContext = mongoose.model<ISessionContext>('SessionContext', SessionContextSchema);
