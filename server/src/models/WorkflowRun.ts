import mongoose, { Schema, Document } from 'mongoose';

export type NodeExecutionState =
  | 'PENDING'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'BLOCKED'
  | 'WAITING_FOR_INPUT'
  | 'WAITING_FOR_APPROVAL'
  | 'VERIFIED';

export interface IWorkflowNodeTrace {
  nodeId: string;
  stage:
    | 'INTENT_DETECTION'
    | 'ENTITY_EXTRACTION'
    | 'ACTION_SELECTION'
    | 'PERMISSION_VALIDATION'
    | 'WORKFLOW_OPTIMIZATION'
    | 'EXECUTION'
    | 'STATE_VERIFICATION'
    | 'RECOVERY'
    | 'COMPLETION';
  label: string;
  actionId?: string;
  status: NodeExecutionState;
  startedAt?: Date;
  completedAt?: Date;
  durationMs?: number;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
  verification?: {
    verified: boolean;
    beforeState?: Record<string, unknown>;
    afterState?: Record<string, unknown>;
    evidence?: string;
  };
  error?: string;
}

export interface IWorkflowRun extends Document {
  workflowId: string;
  sessionId: string;
  userId: string;
  userEmail: string;
  userRole: string;
  originalRequest: string;
  intentMode: 'llm-structured' | 'demo-deterministic';
  interpretedIntent: Record<string, unknown>;
  plannerReport: Record<string, unknown>;
  status: NodeExecutionState;
  nodes: IWorkflowNodeTrace[];
  clarification?: {
    needed: boolean;
    question?: string;
    field?: string;
    options?: Array<{ label: string; value: string; meta?: Record<string, unknown> }>;
    pendingActionId?: string;
    pendingInput?: Record<string, unknown>;
  };
  approval?: {
    required: boolean;
    approved?: boolean;
    approvedBy?: string;
    rejected?: boolean;
    reason?: string;
    riskLevel?: string;
  };
  finalResult?: Record<string, unknown>;
  idempotencyKey?: string;
  totalDurationMs: number;
  createdAt: Date;
  updatedAt: Date;
}

const WorkflowRunSchema = new Schema<IWorkflowRun>(
  {
    workflowId: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    userEmail: { type: String, required: true },
    userRole: { type: String, required: true },
    originalRequest: { type: String, required: true },
    intentMode: { type: String, enum: ['llm-structured', 'demo-deterministic'], required: true },
    interpretedIntent: { type: Schema.Types.Mixed, default: {} },
    plannerReport: { type: Schema.Types.Mixed, default: {} },
    status: {
      type: String,
      enum: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'BLOCKED', 'WAITING_FOR_INPUT', 'WAITING_FOR_APPROVAL', 'VERIFIED'],
      default: 'PENDING'
    },
    nodes: { type: Schema.Types.Mixed, default: [] },
    clarification: { type: Schema.Types.Mixed },
    approval: { type: Schema.Types.Mixed },
    finalResult: { type: Schema.Types.Mixed },
    idempotencyKey: { type: String, index: true },
    totalDurationMs: { type: Number, default: 0 }
  },
  { timestamps: true }
);

export const WorkflowRun = mongoose.model<IWorkflowRun>('WorkflowRun', WorkflowRunSchema);
