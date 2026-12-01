import { UserRole } from '../models/User.js';
import { hasPermissions, Permission } from '../security/rbac.js';
import { ACTION_REGISTRY } from './registry.js';
import {
  CandidateWorkflow,
  CapabilityKey,
  CostWeights,
  PlannedStep,
  PlannerReport,
  RegisteredAction,
  RiskLevel
} from './types.js';

const RISK_SCORE: Record<RiskLevel, number> = {
  LOW: 1,
  MEDIUM: 3,
  HIGH: 7,
  CRITICAL: 12
};

export const DEFAULT_COST_WEIGHTS: CostWeights = {
  actionCount: 100,
  executionTime: 0.05,
  risk: 5,
  resourceUsage: 2
};

function stateKey(caps: Set<CapabilityKey>): string {
  return Array.from(caps).sort().join('|');
}

function satisfiesAll(have: Set<CapabilityKey>, required: CapabilityKey[]): boolean {
  return required.every((cap) => have.has(cap));
}

/**
 * Graph-based Shortest Valid Workflow Planner.
 * Explores the state-capability DAG from initialCapabilities to goalCapabilities,
 * enumerating valid action sequences that respect all preconditions & dependencies,
 * computing exact cost under CostWeights, and validating RBAC permissions.
 */
export function planShortestWorkflow(params: {
  goalCapabilities: CapabilityKey[];
  initialCapabilities?: CapabilityKey[];
  actorRole: UserRole;
  costWeights?: CostWeights;
  maxDepth?: number;
}): PlannerReport {
  const weights = params.costWeights || DEFAULT_COST_WEIGHTS;
  const maxDepth = params.maxDepth || 5;
  const initialSet = new Set<CapabilityKey>(params.initialCapabilities || []);
  const goalCaps = params.goalCapabilities;

  // If goal is already satisfied in initial state
  if (satisfiesAll(initialSet, goalCaps)) {
    return {
      goalCapabilities: goalCaps,
      initialCapabilities: Array.from(initialSet),
      availableActionsConsidered: ACTION_REGISTRY.length,
      validCandidatesFound: 0,
      selectedWorkflow: null,
      unoptimizedBaseline: null,
      alternativeWorkflows: [],
      actionSavings: null,
      excludedSteps: [],
      validityProof: ['Target goal capabilities are already satisfied in the current state.'],
      permissionSummary: { allowed: true, blockedActions: [] }
    };
  }

  // Backward relevance pruning: keep only actions that produce a goal capability
  // or produce a precondition required by another relevant action.
  const neededCaps = new Set<CapabilityKey>(goalCaps);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const action of ACTION_REGISTRY) {
      if (action.produces.some((c) => neededCaps.has(c))) {
        for (const pre of action.preconditions) {
          if (!neededCaps.has(pre)) {
            neededCaps.add(pre);
            expanded = true;
          }
        }
      }
    }
  }

  const relevantActions = ACTION_REGISTRY.filter((a) => a.produces.some((c) => neededCaps.has(c)));

  // BFS exploration of valid non-cyclic action sequences over relevant actions
  interface SearchNode {
    caps: Set<CapabilityKey>;
    steps: RegisteredAction[];
  }

  const queue: SearchNode[] = [{ caps: new Set(initialSet), steps: [] }];
  const completeSequences: RegisteredAction[][] = [];
  const visitedBestLength = new Map<string, number>();
  visitedBestLength.set(stateKey(initialSet), 0);

  while (queue.length > 0 && completeSequences.length < 25) {
    const current = queue.shift()!;
    if (current.steps.length >= maxDepth) continue;

    for (const action of relevantActions) {
      // Must satisfy action preconditions
      if (!satisfiesAll(current.caps, action.preconditions)) continue;
      // Avoid repeating same action
      if (current.steps.some((s) => s.id === action.id)) continue;
      // Must produce at least one new relevant capability
      const newRelevantCaps = action.produces.filter((c) => neededCaps.has(c) && !current.caps.has(c));
      if (newRelevantCaps.length === 0) continue;

      const nextCaps = new Set(current.caps);
      for (const c of action.produces) nextCaps.add(c);
      const nextSteps = [...current.steps, action];

      if (satisfiesAll(nextCaps, goalCaps)) {
        completeSequences.push(nextSteps);
        continue;
      }

      const key = stateKey(nextCaps);
      const prevLen = visitedBestLength.get(key);
      if (prevLen === undefined || nextSteps.length <= prevLen + 1) {
        if (prevLen === undefined || nextSteps.length < prevLen) {
          visitedBestLength.set(key, nextSteps.length);
        }
        queue.push({ caps: nextCaps, steps: nextSteps });
      }
    }
  }

  // Convert sequences into scored CandidateWorkflows
  const candidates: CandidateWorkflow[] = completeSequences.map((seq, idx) => {
    const blockedSteps: Array<{ actionId: string; missingPermissions: Permission[] }> = [];
    const plannedSteps: PlannedStep[] = seq.map((act) => {
      const permCheck = hasPermissions(params.actorRole, act.requiredPermissions);
      if (!permCheck.allowed) {
        blockedSteps.push({ actionId: act.id, missingPermissions: permCheck.missing });
      }
      return {
        actionId: act.id,
        name: act.name,
        description: act.description,
        domain: act.domain,
        preconditions: act.preconditions,
        produces: act.produces,
        requiredPermissions: act.requiredPermissions,
        riskLevel: act.riskLevel,
        requiresApproval: Boolean(act.requiresApproval),
        isMutation: act.isMutation,
        estimatedTimeMs: act.estimatedTimeMs,
        resourceWeight: act.resourceWeight,
        rationale: `Satisfies [${act.produces.join(', ')}]${
          act.preconditions.length ? ` using [${act.preconditions.join(', ')}]` : ' directly from initial state'
        }.`
      };
    });

    const actionCount = plannedSteps.length;
    const totalEstimatedTimeMs = plannedSteps.reduce((s, st) => s + st.estimatedTimeMs, 0);
    const totalRiskScore = plannedSteps.reduce((s, st) => s + RISK_SCORE[st.riskLevel], 0);
    const totalResourceWeight = plannedSteps.reduce((s, st) => s + st.resourceWeight, 0);
    const totalCost = Number(
      (
        actionCount * weights.actionCount +
        totalEstimatedTimeMs * weights.executionTime +
        totalRiskScore * weights.risk +
        totalResourceWeight * weights.resourceUsage
      ).toFixed(2)
    );

    return {
      id: `PLAN-${idx + 1}`,
      label: actionCount === 1 ? `Direct Optimized (${seq[0].name})` : `${actionCount}-Step Pipeline (${seq.map((s) => s.id).join(' → ')})`,
      steps: plannedSteps,
      actionCount,
      totalEstimatedTimeMs,
      totalRiskScore,
      totalResourceWeight,
      totalCost,
      permitted: blockedSteps.length === 0,
      blockedSteps
    };
  });

  // Sort candidates by: permitted first (if any permitted exist), then lowest totalCost, then fewest steps
  const anyPermitted = candidates.some((c) => c.permitted);
  const sorted = [...candidates].sort((a, b) => {
    if (anyPermitted && a.permitted !== b.permitted) return a.permitted ? -1 : 1;
    if (a.totalCost !== b.totalCost) return a.totalCost - b.totalCost;
    return a.actionCount - b.actionCount;
  });

  const selected = sorted[0] || null;

  // Pick the highest-action-count valid alternative as the unoptimized baseline for transparent comparison
  const unoptimizedBaseline =
    sorted.length > 1
      ? [...sorted].sort((a, b) => b.actionCount - a.actionCount || b.totalCost - a.totalCost)[0]
      : null;

  const selectedActionIds = new Set(selected?.steps.map((s) => s.actionId) || []);
  const excludedSteps: Array<{ actionId: string; reason: string }> = [];

  if (unoptimizedBaseline && selected) {
    for (const step of unoptimizedBaseline.steps) {
      if (!selectedActionIds.has(step.actionId)) {
        excludedSteps.push({
          actionId: step.actionId,
          reason: `Redundant intermediate step when using ${selected.steps.map((s) => s.actionId).join(' → ')}, saving action overhead and latency.`
        });
      }
    }
  }

  // Also explain skipped precondition steps if initial state already satisfied them
  if (initialSet.size > 0) {
    for (const act of ACTION_REGISTRY) {
      if (!selectedActionIds.has(act.id) && act.produces.some((p) => initialSet.has(p))) {
        if (!excludedSteps.some((e) => e.actionId === act.id)) {
          excludedSteps.push({
            actionId: act.id,
            reason: `Skipped because [${act.produces.filter((p) => initialSet.has(p)).join(', ')}] was already resolved in the request/session context.`
          });
        }
      }
    }
  }

  const actionSavings =
    selected && unoptimizedBaseline && unoptimizedBaseline.actionCount > selected.actionCount
      ? {
          actionsSaved: unoptimizedBaseline.actionCount - selected.actionCount,
          timeSavedMs: Math.max(0, unoptimizedBaseline.totalEstimatedTimeMs - selected.totalEstimatedTimeMs),
          percentFewerActions: Math.round(
            ((unoptimizedBaseline.actionCount - selected.actionCount) / unoptimizedBaseline.actionCount) * 100
          )
        }
      : null;

  const validityProof: string[] = [];
  if (selected) {
    validityProof.push(
      `Goal capabilities [${goalCaps.join(', ')}] are provably reachable from initial state [${
        Array.from(initialSet).join(', ') || '∅'
      }].`
    );
    let runningCaps = new Set(initialSet);
    selected.steps.forEach((step, i) => {
      validityProof.push(
        `Step ${i + 1} (${step.actionId}): preconditions [${step.preconditions.join(', ') || 'none'}] ⊆ available [${
          Array.from(runningCaps).join(', ') || '∅'
        }] → produces [${step.produces.join(', ')}].`
      );
      step.produces.forEach((p) => runningCaps.add(p));
    });
    validityProof.push(
      selected.permitted
        ? `RBAC check passed for role ${params.actorRole} across all ${selected.actionCount} step(s).`
        : `RBAC validation blocked execution: role ${params.actorRole} lacks ${selected.blockedSteps
            .map((b) => b.missingPermissions.join(', '))
            .join('; ')}.`
    );
  }

  return {
    goalCapabilities: goalCaps,
    initialCapabilities: Array.from(initialSet),
    availableActionsConsidered: ACTION_REGISTRY.length,
    validCandidatesFound: candidates.length,
    selectedWorkflow: selected,
    unoptimizedBaseline: unoptimizedBaseline && unoptimizedBaseline.id !== selected?.id ? unoptimizedBaseline : null,
    alternativeWorkflows: sorted.slice(1, 5),
    actionSavings,
    excludedSteps,
    validityProof,
    permissionSummary: {
      allowed: Boolean(selected?.permitted),
      blockedActions: selected?.blockedSteps || []
    }
  };
}
