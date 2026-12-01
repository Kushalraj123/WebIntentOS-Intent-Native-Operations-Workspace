import { z } from 'zod';
import { Permission } from '../security/rbac.js';
import { AuthActor } from '../security/authMiddleware.js';

export type CapabilityKey =
  | 'product_ids_known'
  | 'product_catalog'
  | 'product_records'
  | 'product_comparison'
  | 'product_id_known'
  | 'stock_updated'
  | 'price_updated'
  | 'payment_id_known'
  | 'payment_record'
  | 'payment_records'
  | 'order_record'
  | 'order_records'
  | 'overdue_orders'
  | 'order_status_updated'
  | 'payment_diagnosis'
  | 'sales_aggregated'
  | 'sales_report_exported'
  | 'customer_records'
  | 'high_spend_customers'
  | 'customer_report_exported'
  | 'session_records_available'
  | 'session_records_exported';

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface ExecutionContext {
  actor: AuthActor;
  sessionId: string;
  workflowId: string;
  idempotencyKey?: string;
  sharedState: Record<string, unknown>;
}

export interface ActionExecutionResult {
  success: boolean;
  data?: Record<string, unknown>;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  resourceType: string;
  resourceId?: string | null;
  clarificationNeeded?: {
    question: string;
    field: string;
    options: Array<{ label: string; value: string; meta?: Record<string, unknown> }>;
  };
  error?: {
    code: string;
    message: string;
    retryable: boolean;
  };
}

export interface VerificationResult {
  verified: boolean;
  evidence: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

export interface RegisteredAction<TInput = Record<string, unknown>> {
  id: string;
  name: string;
  description: string;
  domain: 'products' | 'payments' | 'orders' | 'customers' | 'reports' | 'context';
  inputSchema: z.ZodType<TInput>;
  outputDescription: string;
  requiredPermissions: Permission[];
  preconditions: CapabilityKey[];
  produces: CapabilityKey[];
  dependencies: string[];
  riskLevel: RiskLevel;
  requiresApproval?: boolean;
  isMutation: boolean;
  estimatedTimeMs: number;
  resourceWeight: number;
  execute: (ctx: ExecutionContext, input: TInput) => Promise<ActionExecutionResult>;
  verify: (ctx: ExecutionContext, input: TInput, execResult: ActionExecutionResult) => Promise<VerificationResult>;
}

export interface CostWeights {
  actionCount: number;
  executionTime: number;
  risk: number;
  resourceUsage: number;
}

export interface PlannedStep {
  actionId: string;
  name: string;
  description: string;
  domain: string;
  preconditions: CapabilityKey[];
  produces: CapabilityKey[];
  requiredPermissions: Permission[];
  riskLevel: RiskLevel;
  requiresApproval: boolean;
  isMutation: boolean;
  estimatedTimeMs: number;
  resourceWeight: number;
  rationale: string;
}

export interface CandidateWorkflow {
  id: string;
  label: string;
  steps: PlannedStep[];
  actionCount: number;
  totalEstimatedTimeMs: number;
  totalRiskScore: number;
  totalResourceWeight: number;
  totalCost: number;
  permitted: boolean;
  blockedSteps: Array<{ actionId: string; missingPermissions: Permission[] }>;
}

export interface PlannerReport {
  goalCapabilities: CapabilityKey[];
  initialCapabilities: CapabilityKey[];
  availableActionsConsidered: number;
  validCandidatesFound: number;
  selectedWorkflow: CandidateWorkflow | null;
  unoptimizedBaseline: CandidateWorkflow | null;
  alternativeWorkflows: CandidateWorkflow[];
  actionSavings: {
    actionsSaved: number;
    timeSavedMs: number;
    percentFewerActions: number;
  } | null;
  excludedSteps: Array<{ actionId: string; reason: string }>;
  validityProof: string[];
  permissionSummary: {
    allowed: boolean;
    blockedActions: Array<{ actionId: string; missingPermissions: Permission[] }>;
  };
}
