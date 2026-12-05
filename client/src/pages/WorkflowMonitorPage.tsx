import React, { useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Eye, GitCompare, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { WorkflowGraph, WorkflowNodeTrace } from '../components/WorkflowGraph';

interface WorkflowNodeDetail extends WorkflowNodeTrace {
  verification?: {
    verified: boolean;
    evidence?: string;
  };
  output?: Record<string, unknown>;
}

interface WorkflowSummary {
  workflowId: string;
  originalRequest: string;
  userEmail: string;
  userRole: string;
  status: string;
  intentMode?: string;
  interpretedIntent?: {
    goal?: string;
    confidence?: number;
    outputFormat?: string;
    entities?: Record<string, unknown>;
  };
  totalDurationMs: number;
  nodes: WorkflowNodeDetail[];
  plannerReport?: {
    selectedWorkflow?: { actionCount: number; steps: Array<{ actionId: string }> };
    unoptimizedBaseline?: { actionCount: number; steps: Array<{ actionId: string }> };
    actionSavings?: { actionsSaved: number; percentFewerActions?: number };
    permissionSummary?: { allowed: boolean; blockedActions?: Array<{ actionId: string; missingPermissions: string[] }> };
  };
  finalResult?: Record<string, unknown>;
  createdAt: string;
}

function statusPillClass(status: string) {
  if (status === 'VERIFIED' || status === 'COMPLETED') {
    return 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
  }
  if (status === 'BLOCKED' || status === 'FAILED') {
    return 'bg-rose-500/15 text-rose-400 border border-rose-500/30';
  }
  if (status === 'WAITING_FOR_INPUT' || status === 'WAITING_FOR_APPROVAL') {
    return 'bg-amber-500/15 text-amber-400 border border-amber-500/30';
  }
  return 'bg-slate-200 dark:bg-slate-800 text-slate-300 border border-slate-700';
}

export const WorkflowMonitorPage: React.FC = () => {
  const [items, setItems] = useState<WorkflowSummary[]>([]);
  const [selected, setSelected] = useState<WorkflowSummary | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [error, setError] = useState('');
  const replayPanelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apiRequest<{ items: WorkflowSummary[] }>(`/governance/workflows?status=${statusFilter}`)
      .then((res) => {
        setItems(res.items);
        if (res.items.length > 0) {
          setSelected((prev) => {
            if (prev && res.items.some((r) => r.workflowId === prev.workflowId)) return prev;
            return res.items[0];
          });
        } else {
          setSelected(null);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load workflows.'));
  }, [statusFilter]);

  const handleInspect = async (w: WorkflowSummary) => {
    setSelected(w);
    setLoadingDetail(true);
    replayPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    try {
      const res = await apiRequest<{ workflow: WorkflowSummary }>(`/governance/workflows/${w.workflowId}`);
      if (res.workflow) {
        setSelected(res.workflow);
      }
    } catch {
      // Keep the table row snapshot if detail fetch fails
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Workflow Monitor & Execution Replay</h1>
          <p className="text-xs text-slate-500">
            Inspect historical and live intent executions with interactive React Flow replay and step-level traces.
          </p>
        </div>
        <select
          aria-label="Filter workflow status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-obsidian-900 border border-slate-300 dark:border-slate-700"
        >
          <option value="ALL">All Statuses</option>
          <option value="VERIFIED">VERIFIED</option>
          <option value="BLOCKED">BLOCKED</option>
          <option value="WAITING_FOR_INPUT">WAITING_FOR_INPUT</option>
          <option value="WAITING_FOR_APPROVAL">WAITING_FOR_APPROVAL</option>
          <option value="FAILED">FAILED</option>
        </select>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      {selected && (
        <div
          ref={replayPanelRef}
          className="scroll-mt-24 p-4 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 font-bold min-w-0">
              <Activity className="w-4 h-4 text-cyanpulse-400 shrink-0" />
              <span className="font-mono text-electric-400">{selected.workflowId}</span>
              <span className="truncate">— "{selected.originalRequest}"</span>
              {loadingDetail && <span className="text-[11px] font-normal text-slate-400">Refreshing...</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-slate-400">
                {selected.userEmail} ({selected.userRole}) • {selected.totalDurationMs}ms
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusPillClass(selected.status)}`}>
                {selected.status}
              </span>
            </div>
          </div>

          <WorkflowGraph nodesTrace={selected.nodes} heightClass="h-[460px] md:h-[310px]" />

          {/* Replay Step Trace, Planner Summary & Final Output */}
          <div className="grid lg:grid-cols-2 gap-4 pt-1">
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Step-by-Step Execution Trace ({selected.nodes?.length || 0} stages)
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {(selected.nodes || []).map((n) => (
                  <div
                    key={n.nodeId}
                    className="p-2.5 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 font-semibold min-w-0">
                        {n.status === 'BLOCKED' ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : n.status === 'FAILED' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        )}
                        <span className="truncate">{n.label}</span>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${statusPillClass(n.status)}`}>
                        {n.status}
                      </span>
                    </div>
                    {n.actionId && <div className="font-mono text-[10px] text-cyanpulse-400">Action: {n.actionId}</div>}
                    {n.verification?.evidence && <div className="text-[11px] text-emerald-400">{n.verification.evidence}</div>}
                    {n.error && <div className="text-[11px] text-rose-400">{n.error}</div>}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <GitCompare className="w-3.5 h-3.5 text-cyanpulse-400" />
                Intent, Optimization & Final Result
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                {selected.interpretedIntent?.goal && (
                  <div>
                    <span className="text-slate-500">Extracted Goal:</span>{' '}
                    <span className="font-semibold text-electric-400">{selected.interpretedIntent.goal}</span>
                  </div>
                )}
                {selected.plannerReport?.selectedWorkflow && (
                  <div className="font-mono text-[11px] text-slate-300">
                    Plan: {selected.plannerReport.selectedWorkflow.steps.map((s) => s.actionId).join(' → ')} (
                    {selected.plannerReport.selectedWorkflow.actionCount} step
                    {selected.plannerReport.selectedWorkflow.actionCount === 1 ? '' : 's'}
                    {selected.plannerReport.actionSavings?.actionsSaved
                      ? `, saved ${selected.plannerReport.actionSavings.actionsSaved}`
                      : ''}
                    )
                  </div>
                )}
                {selected.finalResult && (
                  <pre className="p-2 rounded-lg bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono overflow-x-auto max-h-40">
                    {JSON.stringify(selected.finalResult, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900">
        <table className="w-full min-w-[640px] text-xs">
          <thead className="bg-slate-50 dark:bg-obsidian-950 text-slate-500">
            <tr>
              <th className="text-left p-3">Workflow ID</th>
              <th className="text-left p-3">Request</th>
              <th className="text-left p-3">Actor</th>
              <th className="text-center p-3">Steps</th>
              <th className="text-center p-3">Status</th>
              <th className="text-right p-3">Replay</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((w) => {
              const isSelected = selected?.workflowId === w.workflowId;
              return (
                <tr
                  key={w.workflowId}
                  className={
                    isSelected
                      ? 'bg-electric-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-obsidian-950/60'
                  }
                >
                  <td className="p-3 font-mono text-electric-400">{w.workflowId}</td>
                  <td className="p-3 max-w-xs truncate">{w.originalRequest}</td>
                  <td className="p-3">
                    {w.userEmail} ({w.userRole})
                  </td>
                  <td className="p-3 text-center font-mono">
                    {w.plannerReport?.selectedWorkflow?.actionCount ?? '-'}
                    {w.plannerReport?.actionSavings?.actionsSaved
                      ? ` (saved ${w.plannerReport.actionSavings.actionsSaved})`
                      : ''}
                  </td>
                  <td className="p-3 text-center">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusPillClass(w.status)}`}>
                      {w.status}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleInspect(w)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                        isSelected
                          ? 'bg-electric-600 text-white shadow-sm'
                          : 'bg-electric-500/15 text-electric-400 hover:bg-electric-500/25'
                      }`}
                    >
                      <Eye className="w-3 h-3" /> {isSelected ? 'Inspecting' : 'Inspect'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
