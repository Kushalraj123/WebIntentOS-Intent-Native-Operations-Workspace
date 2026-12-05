import { v4 as uuidv4 } from 'uuid';
import { AuthActor } from '../security/authMiddleware.js';
import { recordAuditLog } from '../security/auditService.js';
import { checkIdempotency, storeIdempotencyResponse } from '../security/idempotency.js';
import { WorkflowRun, IWorkflowNodeTrace, NodeExecutionState } from '../models/WorkflowRun.js';
import { SessionContext } from '../models/SessionContext.js';
import { AppSettings } from '../models/AppSettings.js';
import { getActionById } from './registry.js';
import { planShortestWorkflow, DEFAULT_COST_WEIGHTS } from './planner.js';
import { interpretNaturalLanguageIntent, InterpretedIntent } from './intentEngine.js';
import { CapabilityKey, CostWeights, ExecutionContext, PlannerReport } from './types.js';

function buildStepInput(intent: InterpretedIntent, overrides?: Record<string, unknown>): Record<string, unknown> {
  return {
    ...intent.entities,
    ...(intent.entities.stockValue !== undefined ? { stock: intent.entities.stockValue } : {}),
    ...(intent.entities.priceValue !== undefined ? { price: intent.entities.priceValue } : {}),
    ...(intent.entities.orderStatus !== undefined ? { status: intent.entities.orderStatus } : {}),
    ...(intent.entities.paymentStatus !== undefined ? { status: intent.entities.paymentStatus } : {}),
    ...(intent.dateRange
      ? {
          fromDate: intent.dateRange.fromDate,
          toDate: intent.dateRange.toDate,
          periodLabel: intent.dateRange.periodLabel
        }
      : {}),
    ...overrides
  };
}

async function getActiveCostWeights(): Promise<{ weights: CostWeights; requireApprovalForHighRisk: boolean; aiMode: 'auto' | 'demo-deterministic' | 'llm-structured' }> {
  const settings = await AppSettings.findOne({ key: 'global' }).lean();
  return {
    weights: settings?.costWeights || DEFAULT_COST_WEIGHTS,
    requireApprovalForHighRisk: settings?.requireApprovalForHighRisk ?? true,
    aiMode: settings?.aiProviderMode || 'auto'
  };
}

async function updateUserSessionContext(params: {
  actor: AuthActor;
  sessionId: string;
  request: string;
  goal: string;
  workflowId: string;
  sharedState: Record<string, unknown>;
}) {
  const existing = await SessionContext.findOne({ userId: params.actor.userId, sessionId: params.sessionId });
  const lastRecords = (params.sharedState.lastRecords as Array<Record<string, unknown>>) || existing?.lastRecords || [];
  const lastEntityType = (params.sharedState.lastResultType as string) || existing?.lastEntityType;
  const nextHistory = [
    ...(existing?.history || []).slice(-9),
    { request: params.request, goal: params.goal, workflowId: params.workflowId, timestamp: new Date() }
  ];

  await SessionContext.findOneAndUpdate(
    { userId: params.actor.userId, sessionId: params.sessionId },
    {
      $set: {
        lastEntityType,
        lastRecords,
        lastQueryMeta: params.sharedState.lastQueryMeta || existing?.lastQueryMeta,
        lastWorkflowId: params.workflowId,
        history: nextHistory
      }
    },
    { upsert: true, new: true }
  );
}

export async function executeIntentCommand(params: {
  request: string;
  actor: AuthActor;
  sessionId: string;
  idempotencyKey?: string;
  skipApprovalGate?: boolean;
}) {
  const startedAt = Date.now();
  const workflowId = `WF-${uuidv4().slice(0, 8).toUpperCase()}`;

  // 1. Idempotency Guard
  const dup = await checkIdempotency(params.actor.userId, params.idempotencyKey);
  if (dup.isDuplicate) {
    return {
      duplicateMutationBlocked: true,
      workflowId: dup.workflowId,
      ...(dup.previousResponse as Record<string, unknown>)
    };
  }

  const session = await SessionContext.findOne({ userId: params.actor.userId, sessionId: params.sessionId }).lean();
  const settings = await getActiveCostWeights();

  // 2. AI Intent Interpretation
  const interpretation = await interpretNaturalLanguageIntent({
    request: params.request,
    sessionContext: session,
    preferredMode: settings.aiMode
  });
  const { intent, mode, providerLabel } = interpretation;

  const nodes: IWorkflowNodeTrace[] = [
    {
      nodeId: 'node-intent',
      stage: 'INTENT_DETECTION',
      label: 'Intent Detection',
      status: intent.supported ? 'COMPLETED' : 'FAILED',
      startedAt: new Date(),
      completedAt: new Date(),
      durationMs: 12,
      output: { goal: intent.goal, confidence: intent.confidence, mode, providerLabel }
    },
    {
      nodeId: 'node-entities',
      stage: 'ENTITY_EXTRACTION',
      label: 'Entity & Date Extraction',
      status: intent.supported ? 'COMPLETED' : 'FAILED',
      startedAt: new Date(),
      completedAt: new Date(),
      durationMs: 8,
      output: { entities: intent.entities, dateRange: intent.dateRange, conditions: intent.conditions }
    }
  ];

  // Handle unsupported or missing-parameter intent early
  if (!intent.supported) {
    nodes.push({
      nodeId: 'node-recovery-unsupported',
      stage: 'RECOVERY',
      label: 'Unsupported Intent Recovery',
      status: 'FAILED',
      startedAt: new Date(),
      completedAt: new Date(),
      error: intent.unsupportedReason
    });

    const run = await WorkflowRun.create({
      workflowId,
      sessionId: params.sessionId,
      userId: params.actor.userId,
      userEmail: params.actor.email,
      userRole: params.actor.role,
      originalRequest: params.request,
      intentMode: mode,
      interpretedIntent: intent,
      plannerReport: {},
      status: 'FAILED',
      nodes,
      finalResult: { message: intent.unsupportedReason },
      totalDurationMs: Date.now() - startedAt
    });

    await recordAuditLog({
      workflowId,
      actorId: params.actor.userId,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      actionId: 'intent.interpret',
      resourceType: 'Workflow',
      resourceId: workflowId,
      status: 'FAILED',
      ipAddress: params.actor.ipAddress,
      message: `Unsupported intent rejected: "${params.request}"`
    });

    return run.toObject();
  }

  // 3. Shortest Valid Workflow Planning
  const plannerReport = planShortestWorkflow({
    goalCapabilities: intent.goalCapabilities as CapabilityKey[],
    initialCapabilities: intent.initialCapabilities as CapabilityKey[],
    actorRole: params.actor.role,
    costWeights: settings.weights
  });

  nodes.push({
    nodeId: 'node-action-select',
    stage: 'ACTION_SELECTION',
    label: 'Action Registry Discovery',
    status: plannerReport.selectedWorkflow ? 'COMPLETED' : 'FAILED',
    startedAt: new Date(),
    completedAt: new Date(),
    durationMs: 6,
    output: {
      availableActionsConsidered: plannerReport.availableActionsConsidered,
      validCandidatesFound: plannerReport.validCandidatesFound
    }
  });

  nodes.push({
    nodeId: 'node-optimize',
    stage: 'WORKFLOW_OPTIMIZATION',
    label: 'Shortest-Path Optimization',
    status: plannerReport.selectedWorkflow ? 'COMPLETED' : 'FAILED',
    startedAt: new Date(),
    completedAt: new Date(),
    durationMs: 9,
    output: {
      selectedActionCount: plannerReport.selectedWorkflow?.actionCount || 0,
      baselineActionCount: plannerReport.unoptimizedBaseline?.actionCount || plannerReport.selectedWorkflow?.actionCount || 0,
      actionsSaved: plannerReport.actionSavings?.actionsSaved || 0
    }
  });

  // 4. Permission Validation Gate (Pre-execution RBAC enforcement)
  const permAllowed = plannerReport.permissionSummary.allowed;
  nodes.push({
    nodeId: 'node-permission',
    stage: 'PERMISSION_VALIDATION',
    label: 'RBAC Permission Validation',
    status: permAllowed ? 'COMPLETED' : 'BLOCKED',
    startedAt: new Date(),
    completedAt: new Date(),
    durationMs: 4,
    output: plannerReport.permissionSummary,
    error: permAllowed
      ? undefined
      : `Role ${params.actor.role} is unauthorized: missing ${plannerReport.permissionSummary.blockedActions
          .map((b) => b.missingPermissions.join(', '))
          .join('; ')}`
  });

  if (!plannerReport.selectedWorkflow) {
    const failMsg = 'No valid workflow path found in the Action Registry for the requested goal.';
    nodes.push({
      nodeId: 'node-completion-no-plan',
      stage: 'COMPLETION',
      label: 'No Valid Plan Found',
      status: 'FAILED',
      startedAt: new Date(),
      completedAt: new Date(),
      error: failMsg
    });
    return persistFailedRun(
      {
        workflowId,
        request: params.request,
        actor: params.actor,
        sessionId: params.sessionId,
        intent,
        mode,
        plannerReport,
        nodes,
        startedAt,
        idempotencyKey: params.idempotencyKey
      },
      failMsg
    );
  }

  if (!permAllowed) {
    const blockedMsg = `Security Block: Role ${params.actor.role} does not have permission (${plannerReport.permissionSummary.blockedActions
      .map((b) => b.missingPermissions.join(', '))
      .join(', ')}) to execute ${plannerReport.permissionSummary.blockedActions.map((b) => b.actionId).join(', ')}.`;

    nodes.push({
      nodeId: 'node-completion-blocked',
      stage: 'COMPLETION',
      label: 'Execution Blocked',
      status: 'BLOCKED',
      startedAt: new Date(),
      completedAt: new Date(),
      error: blockedMsg
    });

    const run = await WorkflowRun.create({
      workflowId,
      sessionId: params.sessionId,
      userId: params.actor.userId,
      userEmail: params.actor.email,
      userRole: params.actor.role,
      originalRequest: params.request,
      intentMode: mode,
      interpretedIntent: intent,
      plannerReport,
      status: 'BLOCKED',
      nodes,
      finalResult: { blocked: true, reason: blockedMsg },
      idempotencyKey: params.idempotencyKey,
      totalDurationMs: Date.now() - startedAt
    });

    await recordAuditLog({
      workflowId,
      actorId: params.actor.userId,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      actionId: plannerReport.permissionSummary.blockedActions[0]?.actionId || 'workflow.plan',
      resourceType: 'Security',
      resourceId: intent.entities.productId || intent.entities.orderId || workflowId,
      status: 'BLOCKED',
      verificationPassed: false,
      idempotencyKey: params.idempotencyKey,
      ipAddress: params.actor.ipAddress,
      message: blockedMsg
    });

    return run.toObject();
  }

  // Check if missing required parameters (e.g. target stock number or contextual records)
  if (intent.missingInformation.length > 0) {
    const question = `Additional information needed before execution: ${intent.missingInformation.join(', ')}.`;
    nodes.push({
      nodeId: 'node-recovery-missing',
      stage: 'RECOVERY',
      label: 'Missing Input Clarification',
      status: 'WAITING_FOR_INPUT',
      startedAt: new Date(),
      output: { missingInformation: intent.missingInformation }
    });

    const run = await WorkflowRun.create({
      workflowId,
      sessionId: params.sessionId,
      userId: params.actor.userId,
      userEmail: params.actor.email,
      userRole: params.actor.role,
      originalRequest: params.request,
      intentMode: mode,
      interpretedIntent: intent,
      plannerReport,
      status: 'WAITING_FOR_INPUT',
      nodes,
      clarification: {
        needed: true,
        question,
        field: 'missingInfo',
        options: []
      },
      totalDurationMs: Date.now() - startedAt
    });

    return run.toObject();
  }

  // Check Human Approval Gate for HIGH / CRITICAL risk mutations (when permitted & enabled)
  const highRiskStep = plannerReport.selectedWorkflow.steps.find(
    (s) => s.requiresApproval && settings.requireApprovalForHighRisk
  );
  if (highRiskStep && !params.skipApprovalGate) {
    nodes.push({
      nodeId: `node-exec-${highRiskStep.actionId}`,
      stage: 'EXECUTION',
      label: highRiskStep.name,
      actionId: highRiskStep.actionId,
      status: 'WAITING_FOR_APPROVAL',
      startedAt: new Date(),
      input: buildStepInput(intent),
      output: { reason: `High-risk mutation (${highRiskStep.riskLevel}) requires explicit human approval.` }
    });

    const run = await WorkflowRun.create({
      workflowId,
      sessionId: params.sessionId,
      userId: params.actor.userId,
      userEmail: params.actor.email,
      userRole: params.actor.role,
      originalRequest: params.request,
      intentMode: mode,
      interpretedIntent: intent,
      plannerReport,
      status: 'WAITING_FOR_APPROVAL',
      nodes,
      approval: {
        required: true,
        approved: false,
        riskLevel: highRiskStep.riskLevel,
        reason: `Action ${highRiskStep.actionId} modifies sensitive business state (${intent.goal}). Confirm to proceed.`
      },
      idempotencyKey: params.idempotencyKey,
      totalDurationMs: Date.now() - startedAt
    });

    await recordAuditLog({
      workflowId,
      actorId: params.actor.userId,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      actionId: highRiskStep.actionId,
      resourceType: 'WorkflowApproval',
      resourceId: intent.entities.productId || workflowId,
      status: 'APPROVAL_REQUESTED',
      idempotencyKey: params.idempotencyKey,
      ipAddress: params.actor.ipAddress,
      message: `High-risk action ${highRiskStep.actionId} paused awaiting human approval.`
    });

    return run.toObject();
  }

  // 5. Execute Planned Workflow Steps Sequentially with State Verification & Recovery
  return runPlannedSteps({
    workflowId,
    request: params.request,
    actor: params.actor,
    sessionId: params.sessionId,
    intent,
    mode,
    plannerReport,
    nodes,
    startedAt,
    idempotencyKey: params.idempotencyKey
  });
}

async function runPlannedSteps(params: {
  workflowId: string;
  request: string;
  actor: AuthActor;
  sessionId: string;
  intent: InterpretedIntent;
  mode: 'llm-structured' | 'demo-deterministic';
  plannerReport: PlannerReport;
  nodes: IWorkflowNodeTrace[];
  startedAt: number;
  idempotencyKey?: string;
  startIndex?: number;
  initialSharedState?: Record<string, unknown>;
  inputOverrides?: Record<string, unknown>;
}) {
  const ctx: ExecutionContext = {
    actor: params.actor,
    sessionId: params.sessionId,
    workflowId: params.workflowId,
    idempotencyKey: params.idempotencyKey,
    sharedState: params.initialSharedState || {}
  };

  const steps = params.plannerReport.selectedWorkflow!.steps;
  const startIndex = params.startIndex || 0;
  let lastData: Record<string, unknown> = {};
  let allVerified = true;

  for (let i = startIndex; i < steps.length; i++) {
    const step = steps[i];
    const action = getActionById(step.actionId);
    if (!action) {
      params.nodes.push({
        nodeId: `node-exec-${i}`,
        stage: 'EXECUTION',
        label: step.name,
        actionId: step.actionId,
        status: 'FAILED',
        error: `Action ${step.actionId} missing from registry.`
      });
      return persistFailedRun(params, `Action ${step.actionId} not found.`);
    }

    const rawInput = buildStepInput(params.intent, {
      query: params.intent.entities.productQuery,
      ...params.inputOverrides
    });

    const parsedInput = action.inputSchema.safeParse(rawInput);
    if (!parsedInput.success) {
      const errMsg = `Input validation failed for ${step.actionId}: ${parsedInput.error.issues.map((x) => x.message).join(', ')}`;
      params.nodes.push({
        nodeId: `node-exec-${i}`,
        stage: 'EXECUTION',
        label: step.name,
        actionId: step.actionId,
        status: 'FAILED',
        input: rawInput,
        error: errMsg
      });
      return persistFailedRun(params, errMsg);
    }

    const stepStart = Date.now();
    // Execute with safe retry (max 2 attempts for retryable errors)
    let execResult = await action.execute(ctx, parsedInput.data);
    let attempts = 1;
    while (!execResult.success && execResult.error?.retryable && attempts < 2) {
      attempts += 1;
      execResult = await action.execute(ctx, parsedInput.data);
    }

    // Handle Ambiguity / Clarification Request
    if (execResult.clarificationNeeded) {
      params.nodes.push({
        nodeId: `node-exec-${i}`,
        stage: 'EXECUTION',
        label: step.name,
        actionId: step.actionId,
        status: 'WAITING_FOR_INPUT',
        startedAt: new Date(stepStart),
        durationMs: Date.now() - stepStart,
        input: rawInput,
        output: { clarification: execResult.clarificationNeeded }
      });

      params.nodes.push({
        nodeId: `node-recovery-clarify-${i}`,
        stage: 'RECOVERY',
        label: 'Ambiguity Detected — Clarification Requested',
        status: 'WAITING_FOR_INPUT',
        startedAt: new Date(),
        output: {
          question: execResult.clarificationNeeded.question,
          optionCount: execResult.clarificationNeeded.options.length
        }
      });

      const run = await WorkflowRun.findOneAndUpdate(
        { workflowId: params.workflowId },
        {
          $set: {
            workflowId: params.workflowId,
            sessionId: params.sessionId,
            userId: params.actor.userId,
            userEmail: params.actor.email,
            userRole: params.actor.role,
            originalRequest: params.request,
            intentMode: params.mode,
            interpretedIntent: params.intent,
            plannerReport: params.plannerReport,
            status: 'WAITING_FOR_INPUT',
            nodes: params.nodes,
            clarification: {
              needed: true,
              ...execResult.clarificationNeeded,
              pendingActionId: step.actionId,
              pendingInput: rawInput
            },
            idempotencyKey: params.idempotencyKey,
            totalDurationMs: Date.now() - params.startedAt
          }
        },
        { upsert: true, new: true }
      ).lean();

      await recordAuditLog({
        workflowId: params.workflowId,
        actorId: params.actor.userId,
        actorEmail: params.actor.email,
        actorRole: params.actor.role,
        actionId: step.actionId,
        resourceType: execResult.resourceType,
        status: 'CLARIFICATION_REQUESTED',
        ipAddress: params.actor.ipAddress,
        message: execResult.clarificationNeeded.question
      });

      return run;
    }

    if (!execResult.success) {
      const errMsg = execResult.error?.message || `Action ${step.actionId} failed.`;
      params.nodes.push({
        nodeId: `node-exec-${i}`,
        stage: 'EXECUTION',
        label: step.name,
        actionId: step.actionId,
        status: 'FAILED',
        startedAt: new Date(stepStart),
        completedAt: new Date(),
        durationMs: Date.now() - stepStart,
        input: rawInput,
        error: errMsg
      });
      return persistFailedRun(params, errMsg);
    }

    // Execution succeeded -> Verify State!
    const verification = await action.verify(ctx, parsedInput.data, execResult);
    if (!verification.verified) allVerified = false;

    params.nodes.push({
      nodeId: `node-exec-${i}`,
      stage: 'EXECUTION',
      label: step.name,
      actionId: step.actionId,
      status: 'COMPLETED',
      startedAt: new Date(stepStart),
      completedAt: new Date(),
      durationMs: Date.now() - stepStart,
      input: rawInput,
      output: execResult.data
    });

    params.nodes.push({
      nodeId: `node-verify-${i}`,
      stage: 'STATE_VERIFICATION',
      label: `Verify ${step.name}`,
      actionId: step.actionId,
      status: verification.verified ? 'VERIFIED' : 'FAILED',
      startedAt: new Date(),
      completedAt: new Date(),
      durationMs: 5,
      verification: {
        verified: verification.verified,
        beforeState: verification.beforeState ?? undefined,
        afterState: verification.afterState ?? undefined,
        evidence: verification.evidence
      }
    });

    await recordAuditLog({
      workflowId: params.workflowId,
      actorId: params.actor.userId,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      actionId: step.actionId,
      resourceType: execResult.resourceType,
      resourceId: execResult.resourceId || null,
      status: verification.verified ? 'VERIFIED' : 'FAILED',
      beforeState: execResult.beforeState || verification.beforeState || null,
      afterState: execResult.afterState || verification.afterState || null,
      verificationPassed: verification.verified,
      idempotencyKey: step.isMutation ? params.idempotencyKey || null : null,
      ipAddress: params.actor.ipAddress,
      message: verification.evidence
    });

    lastData = { ...lastData, ...(execResult.data || {}) };
  }

  const finalStatus: NodeExecutionState = allVerified ? 'VERIFIED' : 'FAILED';
  params.nodes.push({
    nodeId: 'node-complete',
    stage: 'COMPLETION',
    label: allVerified ? 'Goal Verified & Completed' : 'Verification Failed',
    status: finalStatus,
    startedAt: new Date(),
    completedAt: new Date(),
    output: { totalStepsExecuted: steps.length - startIndex, verified: allVerified }
  });

  await updateUserSessionContext({
    actor: params.actor,
    sessionId: params.sessionId,
    request: params.request,
    goal: params.intent.goal,
    workflowId: params.workflowId,
    sharedState: ctx.sharedState
  });

  const saved = await WorkflowRun.findOneAndUpdate(
    { workflowId: params.workflowId },
    {
      $set: {
        workflowId: params.workflowId,
        sessionId: params.sessionId,
        userId: params.actor.userId,
        userEmail: params.actor.email,
        userRole: params.actor.role,
        originalRequest: params.request,
        intentMode: params.mode,
        interpretedIntent: params.intent,
        plannerReport: params.plannerReport,
        status: finalStatus,
        nodes: params.nodes,
        clarification: { needed: false },
        finalResult: lastData,
        idempotencyKey: params.idempotencyKey,
        totalDurationMs: Date.now() - params.startedAt
      }
    },
    { upsert: true, new: true }
  ).lean();

  if (params.idempotencyKey) {
    storeIdempotencyResponse(params.actor.userId, params.idempotencyKey, saved, params.workflowId);
  }

  return saved;
}

async function persistFailedRun(
  params: {
    workflowId: string;
    request: string;
    actor: AuthActor;
    sessionId: string;
    intent: InterpretedIntent;
    mode: 'llm-structured' | 'demo-deterministic';
    plannerReport: PlannerReport;
    nodes: IWorkflowNodeTrace[];
    startedAt: number;
    idempotencyKey?: string;
  },
  errorMessage: string
) {
  params.nodes.push({
    nodeId: 'node-recovery-failed',
    stage: 'RECOVERY',
    label: 'Failure Handled',
    status: 'FAILED',
    startedAt: new Date(),
    completedAt: new Date(),
    error: errorMessage
  });

  const saved = await WorkflowRun.findOneAndUpdate(
    { workflowId: params.workflowId },
    {
      $set: {
        workflowId: params.workflowId,
        sessionId: params.sessionId,
        userId: params.actor.userId,
        userEmail: params.actor.email,
        userRole: params.actor.role,
        originalRequest: params.request,
        intentMode: params.mode,
        interpretedIntent: params.intent,
        plannerReport: params.plannerReport,
        status: 'FAILED',
        nodes: params.nodes,
        finalResult: { error: errorMessage },
        idempotencyKey: params.idempotencyKey,
        totalDurationMs: Date.now() - params.startedAt
      }
    },
    { upsert: true, new: true }
  ).lean();

  await recordAuditLog({
    workflowId: params.workflowId,
    actorId: params.actor.userId,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    actionId: 'workflow.execute',
    resourceType: 'Workflow',
    resourceId: params.workflowId,
    status: 'FAILED',
    verificationPassed: false,
    ipAddress: params.actor.ipAddress,
    message: errorMessage
  });

  return saved;
}

export async function resumeWorkflowClarification(params: {
  workflowId: string;
  actor: AuthActor;
  selectedValue: string;
}) {
  const existing = await WorkflowRun.findOne({ workflowId: params.workflowId }).lean();
  if (!existing) throw new Error(`Workflow ${params.workflowId} not found.`);
  if (existing.userId !== params.actor.userId && params.actor.role !== 'ADMIN') {
    throw new Error('Cannot resume another user’s workflow session.');
  }
  if (existing.status !== 'WAITING_FOR_INPUT') {
    throw new Error(`Workflow ${params.workflowId} is in status ${existing.status}, not WAITING_FOR_INPUT.`);
  }

  const intent = existing.interpretedIntent as unknown as InterpretedIntent;
  const plannerReport = existing.plannerReport as unknown as PlannerReport;
  const steps = plannerReport.selectedWorkflow?.steps || [];

  // Mark pending clarification nodes as completed/recovered
  const updatedNodes: IWorkflowNodeTrace[] = (existing.nodes || []).map((n) => {
    if (n.status === 'WAITING_FOR_INPUT') {
      return {
        ...n,
        status: 'COMPLETED',
        completedAt: new Date(),
        output: { ...(n.output || {}), userSelected: params.selectedValue }
      };
    }
    return n;
  });

  const field = existing.clarification?.field || 'productId';
  const overrides: Record<string, unknown> = { [field]: params.selectedValue };
  const initialSharedState: Record<string, unknown> = {};
  if (field === 'productId') {
    intent.entities.productId = params.selectedValue;
    initialSharedState.resolvedProductId = params.selectedValue;
  } else if (field === 'paymentId') {
    intent.entities.paymentId = params.selectedValue;
    initialSharedState.resolvedPaymentId = params.selectedValue;
  }

  // Find index after the entity resolution step
  const pendingActionId = existing.clarification?.pendingActionId;
  const idx = steps.findIndex((s) => s.actionId === pendingActionId);
  const nextIndex = idx >= 0 ? idx + 1 : 0;

  return runPlannedSteps({
    workflowId: existing.workflowId,
    request: existing.originalRequest,
    actor: params.actor,
    sessionId: existing.sessionId,
    intent,
    mode: existing.intentMode,
    plannerReport,
    nodes: updatedNodes,
    startedAt: Date.now(),
    idempotencyKey: existing.idempotencyKey,
    startIndex: nextIndex,
    initialSharedState,
    inputOverrides: overrides
  });
}

export async function resolveWorkflowApproval(params: {
  workflowId: string;
  actor: AuthActor;
  approved: boolean;
}) {
  const existing = await WorkflowRun.findOne({ workflowId: params.workflowId }).lean();
  if (!existing) throw new Error(`Workflow ${params.workflowId} not found.`);
  if (existing.status !== 'WAITING_FOR_APPROVAL') {
    throw new Error(`Workflow ${params.workflowId} is not waiting for approval.`);
  }

  if (!params.approved) {
    const updatedNodes: IWorkflowNodeTrace[] = (existing.nodes || []).map((n) =>
      n.status === 'WAITING_FOR_APPROVAL' ? { ...n, status: 'BLOCKED', error: 'Rejected by approver.' } : n
    );
    updatedNodes.push({
      nodeId: 'node-rejected',
      stage: 'COMPLETION',
      label: 'Approval Rejected',
      status: 'BLOCKED',
      completedAt: new Date()
    });

    const rejectedRun = await WorkflowRun.findOneAndUpdate(
      { workflowId: params.workflowId },
      {
        $set: {
          status: 'BLOCKED',
          nodes: updatedNodes,
          approval: { ...(existing.approval || {}), approved: false, rejected: true, approvedBy: params.actor.email },
          finalResult: { rejected: true, message: 'High-risk mutation was rejected during human approval.' }
        }
      },
      { new: true }
    ).lean();

    await recordAuditLog({
      workflowId: params.workflowId,
      actorId: params.actor.userId,
      actorEmail: params.actor.email,
      actorRole: params.actor.role,
      actionId: 'workflow.approval',
      resourceType: 'WorkflowApproval',
      resourceId: params.workflowId,
      status: 'BLOCKED',
      ipAddress: params.actor.ipAddress,
      message: `High-risk workflow ${params.workflowId} rejected by ${params.actor.email}.`
    });

    return rejectedRun;
  }

  const intent = existing.interpretedIntent as unknown as InterpretedIntent;
  const plannerReport = existing.plannerReport as unknown as PlannerReport;
  const updatedNodes: IWorkflowNodeTrace[] = (existing.nodes || []).filter((n) => n.status !== 'WAITING_FOR_APPROVAL');
  updatedNodes.push({
    nodeId: 'node-approved',
    stage: 'RECOVERY',
    label: 'Human Approval Granted',
    status: 'COMPLETED',
    completedAt: new Date(),
    output: { approvedBy: params.actor.email }
  });

  await WorkflowRun.updateOne(
    { workflowId: params.workflowId },
    { $set: { approval: { ...(existing.approval || {}), approved: true, approvedBy: params.actor.email } } }
  );

  return runPlannedSteps({
    workflowId: existing.workflowId,
    request: existing.originalRequest,
    actor: params.actor,
    sessionId: existing.sessionId,
    intent,
    mode: existing.intentMode,
    plannerReport,
    nodes: updatedNodes,
    startedAt: Date.now(),
    idempotencyKey: existing.idempotencyKey,
    startIndex: 0
  });
}
