import React, { useEffect, useState } from 'react';
import { Check, Lock, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/api';

export const PermissionsPage: React.FC = () => {
  const [matrix, setMatrix] = useState<{ allPermissions: string[]; roles: Record<string, string[]> } | null>(null);
  const [simRole, setSimRole] = useState('ANALYST');
  const [simPerm, setSimPerm] = useState('products:write');
  const [simResult, setSimResult] = useState<{ allowed: boolean; missing: string[] } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ allPermissions: string[]; roles: Record<string, string[]> }>('/governance/permissions')
      .then(setMatrix)
      .catch((err) => setError(err instanceof Error ? err.message : 'Permissions view restricted.'));
  }, []);

  const runSimulation = async () => {
    const res = await apiRequest<{ allowed: boolean; missing: string[] }>('/governance/permissions/simulate', {
      method: 'POST',
      body: JSON.stringify({ role: simRole, permissions: [simPerm] })
    });
    setSimResult(res);
  };

  if (error) return <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>;
  if (!matrix) return <div className="p-6 text-xs text-slate-400">Loading RBAC matrix...</div>;

  const roleNames = Object.keys(matrix.roles);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">RBAC Permissions & Policy Simulator</h1>
        <p className="text-xs text-slate-500">Backend-enforced capability matrix governing both REST endpoints and AI Action Registry.</p>
      </div>

      {/* Live Simulator */}
      <div className="p-4 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
        <Lock className="w-4 h-4 text-electric-400" />
        <span className="text-xs font-semibold">Live Policy Check:</span>
        <select
          value={simRole}
          onChange={(e) => setSimRole(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
        >
          {roleNames.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <select
          value={simPerm}
          onChange={(e) => setSimPerm(e.target.value)}
          className="px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700 font-mono"
        >
          {matrix.allPermissions.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <button
          onClick={runSimulation}
          className="px-3.5 py-1.5 rounded-lg bg-electric-600 text-white text-xs font-semibold flex items-center gap-1"
        >
          <ShieldCheck className="w-3.5 h-3.5" /> Test Permission
        </button>
        {simResult && (
          <span
            className={`px-2.5 py-1 rounded text-xs font-bold ${
              simResult.allowed ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'
            }`}
          >
            {simResult.allowed ? 'ALLOWED' : `BLOCKED (missing ${simResult.missing.join(', ')})`}
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900">
        <table className="w-full min-w-[540px] text-xs">
          <thead className="bg-slate-50 dark:bg-obsidian-950 text-slate-500">
            <tr>
              <th className="text-left p-3">Permission</th>
              {roleNames.map((r) => (
                <th key={r} className="text-center p-3">
                  {r}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {matrix.allPermissions.map((perm) => (
              <tr key={perm}>
                <td className="p-2.5 font-mono text-cyanpulse-400">{perm}</td>
                {roleNames.map((r) => {
                  const granted = matrix.roles[r].includes(perm);
                  return (
                    <td key={r} className="p-2.5 text-center">
                      {granted ? (
                        <Check className="w-4 h-4 text-emerald-400 mx-auto" />
                      ) : (
                        <X className="w-4 h-4 text-slate-600 mx-auto" />
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
