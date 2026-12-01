import React, { useEffect, useState } from 'react';
import { RefreshCw, Save } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export const SettingsPage: React.FC = () => {
  const { hasPermission, theme, toggleTheme, pushNotification } = useAuth();
  const [weights, setWeights] = useState({ actionCount: 100, executionTime: 0.05, risk: 5, resourceUsage: 2 });
  const [requireApproval, setRequireApproval] = useState(true);
  const [runtime, setRuntime] = useState<{ databaseMode: string; aiProvider: string; llmConfigured: boolean } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{
      settings: { costWeights: typeof weights; requireApprovalForHighRisk: boolean };
      runtime: typeof runtime;
    }>('/governance/settings')
      .then((res) => {
        if (res.settings) {
          setWeights(res.settings.costWeights);
          setRequireApproval(res.settings.requireApprovalForHighRisk);
        }
        setRuntime(res.runtime);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Settings access restricted.'));
  }, []);

  const saveSettings = async () => {
    try {
      await apiRequest('/governance/settings', {
        method: 'PATCH',
        body: JSON.stringify({ costWeights: weights, requireApprovalForHighRisk: requireApproval })
      });
      pushNotification('Planner cost weights & safety settings saved.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const resetDemoDb = async () => {
    try {
      await apiRequest('/governance/settings/reset-demo', { method: 'POST' });
      pushNotification('Operational database reset to fresh seeded demo state.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold">Workspace & Planner Settings</h1>
        <p className="text-xs text-slate-500">Configure shortest-path optimization weights, safety gates, and runtime environment.</p>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      {runtime && (
        <div className="p-4 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 grid sm:grid-cols-3 gap-3 text-xs">
          <div>
            <div className="text-slate-500">Database Mode</div>
            <div className="font-mono font-bold text-emerald-400">{runtime.databaseMode}</div>
          </div>
          <div>
            <div className="text-slate-500">AI Intent Provider</div>
            <div className="font-semibold text-cyanpulse-400">{runtime.aiProvider}</div>
          </div>
          <div>
            <div className="text-slate-500">Interface Theme</div>
            <button onClick={toggleTheme} className="mt-0.5 px-2.5 py-1 rounded bg-slate-100 dark:bg-obsidian-950 border border-slate-700 font-semibold">
              Current: {theme.toUpperCase()} (Toggle)
            </button>
          </div>
        </div>
      )}

      <div className="p-5 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <h2 className="text-sm font-bold">Shortest-Valid-Workflow Cost Function Weights</h2>
        <div className="grid sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Action Count Weight</span>
            <input
              type="number"
              value={weights.actionCount}
              onChange={(e) => setWeights({ ...weights, actionCount: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Execution Time Weight (per ms)</span>
            <input
              type="number"
              step="0.01"
              value={weights.executionTime}
              onChange={(e) => setWeights({ ...weights, executionTime: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Risk Penalty Weight</span>
            <input
              type="number"
              value={weights.risk}
              onChange={(e) => setWeights({ ...weights, risk: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Resource Usage Weight</span>
            <input
              type="number"
              value={weights.resourceUsage}
              onChange={(e) => setWeights({ ...weights, resourceUsage: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700 font-mono"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs pt-1">
          <input
            type="checkbox"
            checked={requireApproval}
            onChange={(e) => setRequireApproval(e.target.checked)}
            className="rounded"
          />
          Require Human Approval for HIGH/CRITICAL risk mutations (e.g. Price Modifications)
        </label>

        {hasPermission('settings:write') && (
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              onClick={saveSettings}
              className="px-4 py-2 rounded-xl bg-electric-600 hover:bg-electric-500 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" /> Save Configuration
            </button>
            <button
              onClick={resetDemoDb}
              className="px-4 py-2 rounded-xl border border-amber-500/50 text-amber-400 hover:bg-amber-500/10 text-xs font-semibold flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Reset & Reseed Demo Dataset
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
