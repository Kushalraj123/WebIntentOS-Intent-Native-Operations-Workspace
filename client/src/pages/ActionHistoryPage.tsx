import React, { useEffect, useState } from 'react';
import { CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AuditItem {
  auditId: string;
  workflowId?: string;
  actorEmail: string;
  actorRole: string;
  actionId: string;
  resourceType: string;
  resourceId?: string;
  status: string;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  verificationPassed?: boolean | null;
  idempotencyKey?: string | null;
  message: string;
  timestamp: string;
}

export const ActionHistoryPage: React.FC = () => {
  const [items, setItems] = useState<AuditItem[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ items: AuditItem[] }>(`/governance/audit?search=${encodeURIComponent(search)}&status=${status}`)
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load audit trail.'));
  }, [search, status]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Immutable Action History & Audit Trail</h1>
        <p className="text-xs text-slate-500">
          Every intent execution, UI mutation, RBAC block, before/after state diff, and verification proof.
        </p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      <div className="flex flex-wrap gap-3 bg-white dark:bg-obsidian-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search audit ID, action, actor, resource..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
        >
          <option value="ALL">All Statuses</option>
          <option value="VERIFIED">VERIFIED</option>
          <option value="BLOCKED">BLOCKED</option>
          <option value="FAILED">FAILED</option>
          <option value="CLARIFICATION_REQUESTED">CLARIFICATION_REQUESTED</option>
          <option value="APPROVAL_REQUESTED">APPROVAL_REQUESTED</option>
        </select>
      </div>

      <div className="space-y-2.5">
        {items.map((a) => (
          <div
            key={a.auditId}
            className="p-4 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {a.status === 'BLOCKED' || a.status === 'FAILED' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                )}
                <span className="font-mono font-bold text-electric-400">{a.auditId}</span>
                <span className="font-mono text-cyanpulse-400">{a.actionId}</span>
                {a.workflowId && <span className="font-mono text-[11px] text-slate-400">({a.workflowId})</span>}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    a.status === 'VERIFIED' || a.status === 'SUCCESS'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : a.status === 'BLOCKED' || a.status === 'FAILED'
                      ? 'bg-rose-500/15 text-rose-400'
                      : 'bg-amber-500/15 text-amber-400'
                  }`}
                >
                  {a.status}
                </span>
                <span className="text-[11px] text-slate-400">{new Date(a.timestamp).toLocaleString()}</span>
              </div>
            </div>
            <div className="text-slate-700 dark:text-slate-200">{a.message}</div>
            <div className="text-[11px] text-slate-500">
              Actor: <strong>{a.actorEmail}</strong> ({a.actorRole}) • Resource: {a.resourceType}{' '}
              {a.resourceId ? `(${a.resourceId})` : ''}
              {a.idempotencyKey ? ` • Idempotency: ${a.idempotencyKey}` : ''}
            </div>
            {(a.beforeState || a.afterState) && (
              <div className="grid sm:grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                {a.beforeState && (
                  <div className="p-2 rounded bg-slate-50 dark:bg-obsidian-950 border border-slate-800">
                    <span className="text-slate-400">Before:</span> {JSON.stringify(a.beforeState)}
                  </div>
                )}
                {a.afterState && (
                  <div className="p-2 rounded bg-slate-50 dark:bg-obsidian-950 border border-slate-800">
                    <span className="text-emerald-400">After:</span> {JSON.stringify(a.afterState)}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
