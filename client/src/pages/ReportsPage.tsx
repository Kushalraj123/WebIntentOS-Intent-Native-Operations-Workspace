import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, PlusCircle } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface ReportItem {
  reportId: string;
  title: string;
  type: string;
  format: string;
  fileName: string;
  rowCount: number;
  createdBy: { email: string; role: string };
  createdAt: string;
}

export const ReportsPage: React.FC = () => {
  const { hasPermission, pushNotification } = useAuth();
  const [items, setItems] = useState<ReportItem[]>([]);
  const [format, setFormat] = useState<'CSV' | 'XLSX'>('CSV');
  const [period, setPeriod] = useState<'LAST_MONTH' | 'ALL'>('LAST_MONTH');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const load = () => {
    apiRequest<{ items: ReportItem[] }>('/reports')
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load reports.'));
  };

  useEffect(() => {
    load();
  }, []);

  const generateReport = async () => {
    setGenerating(true);
    setError('');
    try {
      const now = new Date();
      let fromDate: string | undefined;
      let toDate: string | undefined;
      let periodLabel = 'All Orders';

      if (period === 'LAST_MONTH') {
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0);
        const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        fromDate = start.toISOString();
        toDate = end.toISOString();
        periodLabel = start.toLocaleString('en-US', { month: 'long', year: 'numeric' });
      }

      const res = await apiRequest<{ reportId: string; fileName: string }>('/reports/generate', {
        method: 'POST',
        body: JSON.stringify({ type: 'SALES', format, fromDate, toDate, periodLabel })
      });
      pushNotification(`Report ${res.reportId} generated (${res.fileName})`, 'success');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Reports & Exports</h1>
          <p className="text-xs text-slate-500">Generate real CSV/XLSX reports from MongoDB and download artifacts.</p>
        </div>

        {hasPermission('reports:generate') && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as 'LAST_MONTH' | 'ALL')}
              className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-obsidian-900 border border-slate-300 dark:border-slate-700"
            >
              <option value="LAST_MONTH">Last Month</option>
              <option value="ALL">All Available Orders</option>
            </select>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as 'CSV' | 'XLSX')}
              className="px-3 py-2 text-xs rounded-xl bg-white dark:bg-obsidian-900 border border-slate-300 dark:border-slate-700"
            >
              <option value="CSV">CSV</option>
              <option value="XLSX">Excel (XLSX)</option>
            </select>
            <button
              disabled={generating}
              onClick={generateReport}
              className="px-4 py-2 rounded-xl bg-electric-600 hover:bg-electric-500 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {generating ? 'Generating...' : 'Generate Sales Report'}
            </button>
          </div>
        )}
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.length === 0 ? (
          <div className="col-span-full p-8 text-center rounded-2xl border border-dashed border-slate-700 text-xs text-slate-500">
            No reports generated yet. Generate one above or run Demo 3 in the AI Command Center.
          </div>
        ) : (
          items.map((r) => (
            <div
              key={r.reportId}
              className="p-4 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400">
                    <FileSpreadsheet className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">{r.title}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {r.reportId} • {r.format} • {r.rowCount} rows
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-[11px] text-slate-500">
                By {r.createdBy?.email} ({r.createdBy?.role})
              </div>
              <button
                onClick={() => downloadProtectedFile(`/reports/${r.reportId}/download`, r.fileName)}
                className="w-full py-2 rounded-lg bg-slate-100 dark:bg-obsidian-950 hover:border-electric-500 border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Download {r.fileName}
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
