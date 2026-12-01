import React, { useEffect, useState } from 'react';
import { Activity, Eye } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { WorkflowGraph, WorkflowNodeTrace } from '../components/WorkflowGraph';

interface WorkflowSummary {
  workflowId: string;
  originalRequest: string;
  userEmail: string;
  userRole: string;
  status: string;
  totalDurationMs: number;
  nodes: WorkflowNodeTrace[];
  plannerReport?: {
    selectedWorkflow?: { actionCount: number; steps: Array<{ actionId: string }> };
    unoptimizedBaseline?: { actionCount: number };
    actionSavings?: { actionsSaved: number };
  };
  createdAt: string;
}

export const WorkflowMonitorPage: React.FC = () => {
  const [items, setItems] = useState<WorkflowSummary[]>([]);
  const [selected, setSelected] = useState<WorkflowSummary | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ items: WorkflowSummary[] }>(`/governance/workflows?status=${statusFilter}`)
      .then((res) => {
        setItems(res.items);
        if (!selected && res.items.length > 0) setSelected(res.items[0]);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load workflows.'));
  }, [statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Workflow Monitor & Execution Replay</h1>
          <p className="text-xs text-slate-500">Inspect historical and live intent executions with interactive React Flow replay.</p>
        </div>
        <select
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
        <div className="p-4 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <Activity className="w-4 h-4 text-cyanpulse-400" />
              Replay: {selected.workflowId} — "{selected.originalRequest}"
            </div>
            <span className="font-mono text-slate-400">
              {selected.userEmail} ({selected.userRole}) • {selected.totalDurationMs}ms
            </span>
          </div>
          <WorkflowGraph nodesTrace={selected.nodes} heightClass="h-[460px] md:h-[310px]" />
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
            {items.map((w) => (
              <tr key={w.workflowId} className="hover:bg-slate-50 dark:hover:bg-obsidian-950/60">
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
                  <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold">{w.status}</span>
                </td>
                <td className="p-3 text-right">
                  <button
                    onClick={() => setSelected(w)}
                    className="px-2.5 py-1 rounded-lg bg-electric-500/15 text-electric-400 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Eye className="w-3 h-3" /> Inspect
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
