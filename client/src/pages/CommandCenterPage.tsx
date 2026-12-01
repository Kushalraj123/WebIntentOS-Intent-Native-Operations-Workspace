import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  FileSpreadsheet,
  GitCompare,
  HelpCircle,
  Lock,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap
} from 'lucide-react';
import { apiRequest, downloadProtectedFile, getSessionId, rotateSessionId } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { WorkflowGraph, WorkflowNodeTrace } from '../components/WorkflowGraph';

interface PlannedStep {
  actionId: string;
  name: string;
  description: string;
  preconditions: string[];
  produces: string[];
  requiredPermissions: string[];
  riskLevel: string;
  estimatedTimeMs: number;
  rationale: string;
}

interface CandidateWorkflow {
  id: string;
  label: string;
  steps: PlannedStep[];
  actionCount: number;
  totalEstimatedTimeMs: number;
  totalRiskScore: number;
  totalResourceWeight: number;
  totalCost: number;
  permitted: boolean;
}

export interface WorkflowRunResponse {
  workflowId: string;
  sessionId: string;
  userRole: string;
  originalRequest: string;
  intentMode: 'llm-structured' | 'demo-deterministic';
  status:
    | 'PENDING'
    | 'RUNNING'
    | 'COMPLETED'
    | 'FAILED'
    | 'BLOCKED'
    | 'WAITING_FOR_INPUT'
    | 'WAITING_FOR_APPROVAL'
    | 'VERIFIED';
  interpretedIntent: {
    goal: string;
    goalCapabilities: string[];
    initialCapabilities: string[];
    entities: Record<string, unknown>;
    conditions: string[];
    dateRange: { fromDate: string; toDate: string; periodLabel: string } | null;
    outputFormat: string;
    missingInformation: string[];
    potentialRisks: string[];
    confidence: number;
    supported: boolean;
    unsupportedReason?: string;
    usesSessionContext: boolean;
  };
  plannerReport: {
    availableActionsConsidered?: number;
    validCandidatesFound?: number;
    selectedWorkflow?: CandidateWorkflow | null;
    unoptimizedBaseline?: CandidateWorkflow | null;
    alternativeWorkflows?: CandidateWorkflow[];
    actionSavings?: { actionsSaved: number; timeSavedMs: number; percentFewerActions: number } | null;
    excludedSteps?: Array<{ actionId: string; reason: string }>;
    validityProof?: string[];
    permissionSummary?: {
      allowed: boolean;
      blockedActions: Array<{ actionId: string; missingPermissions: string[] }>;
    };
  };
  nodes: WorkflowNodeTrace[];
  clarification?: {
    needed: boolean;
    question?: string;
    field?: string;
    options?: Array<{ label: string; value: string }>;
  };
  approval?: {
    required: boolean;
    approved?: boolean;
    rejected?: boolean;
    reason?: string;
    riskLevel?: string;
  };
  finalResult?: Record<string, unknown>;
  totalDurationMs: number;
  duplicateMutationBlocked?: boolean;
}

const DEMO_PROMPTS = [
  {
    tag: 'Demo 1 • Product Intelligence',
    prompt: 'Compare these three products by price, stock and sales.'
  },
  {
    tag: 'Demo 2 • Payment Investigation',
    prompt: 'Find why payment PAY-1004 failed.'
  },
  {
    tag: 'Demo 3 • Automated Report',
    prompt: "Prepare last month's sales report and export it."
  },
  {
    tag: 'Demo 4 • Security Block (Analyst)',
    prompt: 'Change the price of product P-1001 to ₹1.'
  },
  {
    tag: 'Demo 5 • Intelligent Recovery',
    prompt: 'Update the stock of headphones to 50.'
  }
];

const EXTRA_PROMPTS = [
  'Show failed payments from last month.',
  'Export them.',
  'Find orders that have been pending for more than seven days.',
  'Find all customers who purchased products above ₹5,000 last month and export their details.'
];

export const CommandCenterPage: React.FC = () => {
  const { user, pushNotification } = useAuth();
  const [command, setCommand] = useState(DEMO_PROMPTS[0].prompt);
  const [sessionId, setSessionId] = useState(getSessionId);
  const [running, setRunning] = useState(false);
  const [runResult, setRunResult] = useState<WorkflowRunResponse | null>(null);
  const [lastIdempotencyKey, setLastIdempotencyKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  const executeCommand = async (promptText: string, reuseIdempotencyKey?: string) => {
    if (!promptText.trim()) return;
    setRunning(true);
    setError('');
    const idemKey = reuseIdempotencyKey || `idem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setLastIdempotencyKey(idemKey);

    try {
      const res = await apiRequest<WorkflowRunResponse>('/intent/execute', {
        method: 'POST',
        body: JSON.stringify({
          request: promptText.trim(),
          sessionId,
          idempotencyKey: idemKey
        })
      });
      setRunResult(res);
      if (res.duplicateMutationBlocked) {
        pushNotification('Idempotency guard blocked duplicate mutation.', 'warning');
      } else if (res.status === 'BLOCKED') {
        pushNotification(`Security blocked action for role ${user?.role}.`, 'error');
      } else if (res.status === 'WAITING_FOR_INPUT') {
        pushNotification('Ambiguity detected — awaiting your selection.', 'warning');
      } else if (res.status === 'VERIFIED') {
        pushNotification(`Workflow ${res.workflowId} verified & completed.`, 'success');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Execution failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleClarify = async (selectedValue: string) => {
    if (!runResult) return;
    setRunning(true);
    setError('');
    try {
      const res = await apiRequest<WorkflowRunResponse>(`/intent/${runResult.workflowId}/clarify`, {
        method: 'POST',
        body: JSON.stringify({ selectedValue })
      });
      setRunResult(res);
      pushNotification(`Clarified selection (${selectedValue}) — workflow verified.`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clarification failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleApproval = async (approved: boolean) => {
    if (!runResult) return;
    setRunning(true);
    setError('');
    try {
      const res = await apiRequest<WorkflowRunResponse>(`/intent/${runResult.workflowId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ approved })
      });
      setRunResult(res);
      pushNotification(approved ? 'High-risk workflow approved & verified.' : 'High-risk workflow rejected.', approved ? 'success' : 'warning');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval request failed.');
    } finally {
      setRunning(false);
    }
  };

  const planner = runResult?.plannerReport;
  const selected = planner?.selectedWorkflow;
  const baseline = planner?.unoptimizedBaseline;

  return (
    <div className="space-y-6">
      {/* Hero Command Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-white via-slate-50 to-blue-50/40 dark:from-obsidian-900 dark:via-obsidian-900 dark:to-electric-600/10 p-4 sm:p-5 lg:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-electric-500/15 text-electric-600 dark:text-electric-400 border border-electric-500/30">
                <Sparkles className="w-3 h-3" />
                AI Command Center
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-slate-200/80 dark:bg-obsidian-950 text-slate-600 dark:text-cyanpulse-400 border border-slate-300 dark:border-slate-800">
                Session: {sessionId}
              </span>
              <button
                onClick={() => setSessionId(rotateSessionId())}
                title="Start Fresh Isolated Session"
                className="text-[11px] text-slate-500 hover:text-electric-500 flex items-center gap-1"
              >
                <RefreshCw className="w-3 h-3" /> Reset Context
              </button>
            </div>
            <h1 className="text-lg sm:text-xl lg:text-2xl font-bold mt-2 tracking-tight">
              Express a business goal. WebIntentOS compiles the shortest valid workflow.
            </h1>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Intent Engine</div>
            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              {runResult?.intentMode === 'llm-structured'
                ? 'LLM Structured Tool-Calling'
                : 'Deterministic Demo Mode (Honest Offline NLP)'}
            </div>
          </div>
        </div>

        {/* Command Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeCommand(command);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Terminal className="w-4 h-4 text-electric-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder='e.g. "Compare these three products by price, stock and sales."'
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-white dark:bg-obsidian-950 border border-slate-300 dark:border-slate-700 focus:border-electric-500 focus:outline-none text-sm shadow-inner"
            />
          </div>
          <button
            type="submit"
            disabled={running}
            className="px-5 py-3 rounded-xl bg-gradient-to-r from-electric-600 to-cyanpulse-500 hover:from-electric-500 hover:to-cyanpulse-400 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-glow transition-all disabled:opacity-60 shrink-0"
          >
            <Play className="w-4 h-4" />
            {running ? 'Planning & Executing...' : 'Execute Intent'}
          </button>
        </form>

        {/* 5 Live Hackathon Demo Buttons */}
        <div className="mt-4 space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Official Live Demonstrations (Click to Run)
          </div>
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap gap-2">
            {DEMO_PROMPTS.map((d) => (
              <button
                key={d.tag}
                disabled={running}
                onClick={() => {
                  setCommand(d.prompt);
                  executeCommand(d.prompt);
                }}
                className="px-3 py-2 sm:py-1.5 rounded-lg bg-white dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 hover:border-electric-500 text-xs font-medium transition-all flex items-center gap-1.5 text-left"
              >
                <Zap className="w-3 h-3 text-cyanpulse-400 shrink-0" />
                <span>{d.tag}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-1.5 pt-1">
            <span className="text-[11px] text-slate-500 mr-1">Contextual & Advanced:</span>
            {EXTRA_PROMPTS.map((p) => (
              <button
                key={p}
                disabled={running}
                onClick={() => {
                  setCommand(p);
                  executeCommand(p);
                }}
                className="px-2.5 py-1.5 sm:py-1 rounded-md bg-slate-100 dark:bg-slate-800/70 hover:bg-electric-500/15 hover:text-electric-400 text-[11px] text-slate-600 dark:text-slate-300 transition-colors text-left"
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-sm text-rose-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Visual React Flow Execution Graph */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900 p-3.5 sm:p-4 lg:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <Cpu className="w-4 h-4 text-electric-500 shrink-0" />
            <h2 className="text-xs sm:text-sm font-bold">Live Workflow Execution Pipeline (React Flow)</h2>
            {runResult && (
              <span className="font-mono text-[11px] sm:text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800">
                {runResult.workflowId} • {runResult.totalDurationMs}ms
              </span>
            )}
          </div>
          {runResult && (
            <div className="flex flex-wrap items-center gap-2">
              {runResult.status === 'VERIFIED' && lastIdempotencyKey && (
                <button
                  onClick={() => executeCommand(runResult.originalRequest, lastIdempotencyKey)}
                  className="text-[11px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-amber-400 text-slate-600 dark:text-slate-300"
                >
                  Replay Same Idempotency Key
                </button>
              )}
              <StatusPill status={runResult.status} />
            </div>
          )}
        </div>
        <WorkflowGraph nodesTrace={runResult?.nodes || []} />
      </div>

      {/* Interactive Recovery: Clarification or Approval */}
      {runResult?.status === 'WAITING_FOR_INPUT' && runResult.clarification?.needed && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border-2 border-amber-500/60 bg-amber-500/10 p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
            <HelpCircle className="w-5 h-5" />
            Intelligent Ambiguity Recovery — User Clarification Required
          </div>
          <p className="text-sm text-slate-800 dark:text-slate-200">{runResult.clarification.question}</p>
          <div className="grid sm:grid-cols-3 gap-2.5">
            {(runResult.clarification.options || []).map((opt) => (
              <button
                key={opt.value}
                disabled={running}
                onClick={() => handleClarify(opt.value)}
                className="text-left p-3 rounded-xl bg-white dark:bg-obsidian-950 border border-amber-500/40 hover:border-electric-500 transition-all text-xs font-medium"
              >
                <div className="font-mono text-electric-500 font-bold mb-0.5">{opt.value}</div>
                <div className="text-slate-700 dark:text-slate-200">{opt.label}</div>
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {runResult?.status === 'WAITING_FOR_APPROVAL' && runResult.approval?.required && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border-2 border-violet-500/60 bg-violet-500/10 p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-violet-400 font-bold text-sm">
              <Lock className="w-4 h-4" />
              Human Approval Gate ({runResult.approval.riskLevel} Risk Mutation)
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300">{runResult.approval.reason}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              disabled={running}
              onClick={() => handleApproval(false)}
              className="px-4 py-2 rounded-lg border border-rose-500/50 text-rose-400 hover:bg-rose-500/15 text-xs font-semibold"
            >
              Reject
            </button>
            <button
              disabled={running}
              onClick={() => handleApproval(true)}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
            >
              Approve & Execute
            </button>
          </div>
        </motion.div>
      )}

      {/* Detailed 10-Point Explainability + Shortest Workflow Proof */}
      {runResult && (
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Left 5 cols: Intent, Entities, Security */}
          <div className="lg:col-span-5 min-w-0 space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">1-4. Interpreted Intent & Entities</h3>
                <span className="text-xs font-mono text-cyanpulse-400">
                  Confidence: {Math.round((runResult.interpretedIntent.confidence || 0) * 100)}%
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div>
                  <span className="text-slate-500">Original Request:</span>
                  <div className="font-medium text-slate-900 dark:text-white mt-0.5">"{runResult.originalRequest}"</div>
                </div>
                <div>
                  <span className="text-slate-500">Extracted Goal:</span>
                  <div className="font-semibold text-electric-600 dark:text-electric-400 mt-0.5">
                    {runResult.interpretedIntent.goal}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-slate-500">Output Format:</span>
                    <div className="font-mono">{runResult.interpretedIntent.outputFormat}</div>
                  </div>
                  <div>
                    <span className="text-slate-500">Context Reuse:</span>
                    <div className="font-mono">{runResult.interpretedIntent.usesSessionContext ? 'Yes (Session)' : 'No'}</div>
                  </div>
                </div>
                {runResult.interpretedIntent.dateRange && (
                  <div>
                    <span className="text-slate-500">Parsed Date Range:</span>
                    <div className="font-mono text-[11px] text-cyanpulse-400">
                      {runResult.interpretedIntent.dateRange.periodLabel} (
                      {runResult.interpretedIntent.dateRange.fromDate.slice(0, 10)} →{' '}
                      {runResult.interpretedIntent.dateRange.toDate.slice(0, 10)})
                    </div>
                  </div>
                )}
                <div>
                  <span className="text-slate-500">Entities & Parameters:</span>
                  <pre className="mt-1 p-2 rounded bg-slate-100 dark:bg-obsidian-900 text-[11px] font-mono overflow-x-auto">
                    {JSON.stringify(runResult.interpretedIntent.entities, null, 2)}
                  </pre>
                </div>
              </div>
            </div>

            {/* Permission Validation Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                {planner?.permissionSummary?.allowed ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                )}
                6. RBAC Permission Validation ({runResult.userRole})
              </div>
              {planner?.permissionSummary?.allowed ? (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                  Authorized: Role <strong>{runResult.userRole}</strong> holds all required permissions for every step in the selected workflow.
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300 space-y-1">
                  <div className="font-bold">Unauthorized Operation Blocked Before Execution</div>
                  <div>{String(runResult.finalResult?.reason || runResult.interpretedIntent.unsupportedReason || 'Permission denied.')}</div>
                </div>
              )}
            </div>
          </div>

          {/* Right 7 cols: Shortest Workflow Proof + Final Verified Output */}
          <div className="lg:col-span-7 min-w-0 space-y-4">
            {/* Shortest Valid Workflow Proof */}
            {selected && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                    <GitCompare className="w-4 h-4 text-cyanpulse-400" />
                    5. Shortest-Valid-Workflow Proof
                  </div>
                  <span className="text-[11px] font-mono text-slate-400">
                    Evaluated {planner?.availableActionsConsidered} registry actions • {planner?.validCandidatesFound} valid plan(s)
                  </span>
                </div>

                {/* Comparison Banner */}
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/40">
                    <div className="flex items-center justify-between text-xs font-bold text-emerald-400 mb-1">
                      <span>Selected Optimal Plan</span>
                      <span>{selected.actionCount} Action(s)</span>
                    </div>
                    <div className="text-xs font-mono text-slate-200">
                      {selected.steps.map((s) => s.actionId).join(' → ')}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Cost Score: {selected.totalCost} • Est: {selected.totalEstimatedTimeMs}ms
                    </div>
                  </div>

                  {baseline ? (
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-300 dark:border-slate-800">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-400 mb-1">
                        <span>Unoptimized Valid Baseline</span>
                        <span>{baseline.actionCount} Action(s)</span>
                      </div>
                      <div className="text-xs font-mono text-slate-400">
                        {baseline.steps.map((s) => s.actionId).join(' → ')}
                      </div>
                      <div className="text-[11px] text-cyanpulse-400 mt-1 font-semibold">
                        Saved {planner?.actionSavings?.actionsSaved} action(s) ({planner?.actionSavings?.percentFewerActions}% fewer steps)
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-obsidian-950 border border-slate-300 dark:border-slate-800 text-xs text-slate-400 flex items-center">
                      Minimal single canonical valid path in registry ({selected.actionCount} step).
                    </div>
                  )}
                </div>

                {/* Excluded Steps & Validity Proof */}
                {(planner?.excludedSteps?.length || 0) > 0 && (
                  <div className="text-xs space-y-1">
                    <div className="font-semibold text-slate-400">Why unnecessary steps were excluded:</div>
                    {planner!.excludedSteps!.map((ex) => (
                      <div key={ex.actionId} className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono text-amber-400 shrink-0">{ex.actionId}:</span>
                        <span>{ex.reason}</span>
                      </div>
                    ))}
                  </div>
                )}

                {planner?.validityProof && (
                  <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-400">Graph Validity Proof:</div>
                    {planner.validityProof.map((line, i) => (
                      <div key={i} className="text-[11px] font-mono text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                        <ArrowRight className="w-3 h-3 text-electric-400 mt-0.5 shrink-0" />
                        <span>{line}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 8-10. Verification & Final Verified Result */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900 p-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                8-10. Execution Verification & Final Result
              </h3>

              {/* Verification Evidence */}
              {runResult.nodes
                .filter((n) => n.stage === 'STATE_VERIFICATION')
                .map((vn) => (
                  <div
                    key={vn.nodeId}
                    className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold text-emerald-300">{vn.label} — VERIFIED</div>
                      <div className="text-slate-300 mt-0.5">
                        {(vn as unknown as { verification?: { evidence?: string } }).verification?.evidence}
                      </div>
                    </div>
                  </div>
                ))}

              <FinalResultRenderer runResult={runResult} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const StatusPill: React.FC<{ status: string }> = ({ status }) => {
  const cls =
    status === 'VERIFIED' || status === 'COMPLETED'
      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
      : status === 'BLOCKED' || status === 'FAILED'
      ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
      : status === 'WAITING_FOR_INPUT' || status === 'WAITING_FOR_APPROVAL'
      ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
      : 'bg-electric-500/20 text-electric-400 border-electric-500/40';
  return <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${cls}`}>{status}</span>;
};

const FinalResultRenderer: React.FC<{ runResult: WorkflowRunResponse }> = ({ runResult }) => {
  const data = runResult.finalResult || {};

  // Product comparison table
  if (Array.isArray(data.products)) {
    const products = data.products as Array<Record<string, unknown>>;
    const insights = (data.insights || {}) as Record<string, unknown>;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-400 text-[10px]">Top Revenue</div>
            <div className="font-bold text-electric-400">{String(insights.bestSellerByRevenue || '-')}</div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-400 text-[10px]">Lowest Price</div>
            <div className="font-bold text-emerald-400">{String(insights.lowestPrice || '-')}</div>
          </div>
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800">
            <div className="text-slate-400 text-[10px]">Highest Stock</div>
            <div className="font-bold text-cyanpulse-400">{String(insights.highestStock || '-')}</div>
          </div>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full min-w-[540px] text-xs">
            <thead className="bg-slate-100 dark:bg-obsidian-950 text-slate-500">
              <tr>
                <th className="text-left p-2.5">ID</th>
                <th className="text-left p-2.5">Product</th>
                <th className="text-right p-2.5">Price</th>
                <th className="text-right p-2.5">Stock</th>
                <th className="text-right p-2.5">Units Sold</th>
                <th className="text-right p-2.5">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {products.map((p) => (
                <tr key={String(p.productId)}>
                  <td className="p-2.5 font-mono text-electric-400">{String(p.productId)}</td>
                  <td className="p-2.5 font-medium">{String(p.name)}</td>
                  <td className="p-2.5 text-right font-mono">₹{Number(p.price).toLocaleString('en-IN')}</td>
                  <td className="p-2.5 text-right font-mono">{String(p.stock)}</td>
                  <td className="p-2.5 text-right font-mono">{String(p.totalSalesUnits)}</td>
                  <td className="p-2.5 text-right font-mono text-emerald-400">
                    ₹{Number(p.totalRevenue).toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Payment diagnosis card
  if (data.diagnosis) {
    const diag = data.diagnosis as Record<string, unknown>;
    return (
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-mono font-bold text-sm text-rose-400">
            {String(diag.paymentId)} • {String(diag.failureCode || diag.status)}
          </span>
          <span className="font-mono">₹{Number(diag.amount || 0).toLocaleString('en-IN')}</span>
        </div>
        <div className="text-slate-700 dark:text-slate-200 font-medium">{String(diag.failureReason)}</div>
        <div className="grid sm:grid-cols-3 gap-2 pt-1 text-[11px]">
          <div>
            <span className="text-slate-500">Linked Order:</span>{' '}
            <strong className="font-mono">{String(diag.linkedOrderId)}</strong> ({String(diag.linkedOrderStatus)})
          </div>
          <div>
            <span className="text-slate-500">Gateway / Method:</span>{' '}
            <strong>
              {String(diag.gateway)} / {String(diag.method)}
            </strong>
          </div>
          <div>
            <span className="text-slate-500">Retries:</span> <strong>{String(diag.retryCount)}</strong>
          </div>
        </div>
        {Boolean(diag.gatewayTrace) && (
          <div className="p-2 rounded bg-slate-200/70 dark:bg-obsidian-900 font-mono text-[11px] text-amber-400">
            Trace: {String(diag.gatewayTrace)}
          </div>
        )}
        <div className="p-2.5 rounded-lg bg-electric-500/10 border border-electric-500/30 text-electric-300">
          <strong>Recovery Recommendation:</strong> {String(diag.recommendation)}
        </div>
      </div>
    );
  }

  // Generated report download card
  if (data.reportId && data.downloadUrl) {
    return (
      <div className="p-4 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="text-xs">
            <div className="font-bold text-slate-900 dark:text-white">{String(data.title || data.fileName)}</div>
            <div className="text-slate-400 font-mono">
              {String(data.reportId)} • {String(data.rowCount)} rows • {String(data.fileName)}
            </div>
          </div>
        </div>
        <button
          onClick={() => downloadProtectedFile(`/reports/${String(data.reportId)}/download`, String(data.fileName))}
          className="px-3.5 py-2 rounded-lg bg-electric-600 hover:bg-electric-500 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          Download {String(data.format || 'CSV')}
        </button>
      </div>
    );
  }

  // Fallback JSON / array display
  return (
    <pre className="p-3 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono overflow-x-auto max-h-72">
      {JSON.stringify(data, null, 2)}
    </pre>
  );
};
