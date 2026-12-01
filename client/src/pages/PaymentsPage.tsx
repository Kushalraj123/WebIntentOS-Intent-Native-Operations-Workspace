import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, Search, Stethoscope, X } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../lib/api';

interface Payment {
  paymentId: string;
  orderId: string;
  customerName: string;
  amount: number;
  method: string;
  gateway: string;
  status: string;
  failureCode?: string;
  failureReason?: string;
  gatewayTrace?: string;
  createdAt: string;
}

export const PaymentsPage: React.FC = () => {
  const [items, setItems] = useState<Payment[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [selected, setSelected] = useState<{ payment: Payment; order?: Record<string, unknown> } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<{ items: Payment[] }>(`/payments?search=${encodeURIComponent(search)}&status=${status}`)
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load payments.'));
  }, [search, status]);

  const investigate = async (paymentId: string) => {
    try {
      const res = await apiRequest<{ payment: Payment; order: Record<string, unknown> }>(
        `/payments/${paymentId}/investigate`
      );
      setSelected(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Investigation failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Payments & Gateway Traces</h1>
          <p className="text-xs text-slate-500">Monitor transactions, investigate failures, and export payment logs.</p>
        </div>
        <button
          onClick={() => downloadProtectedFile('/payments/export', 'payments.csv')}
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      <div className="flex flex-wrap gap-3 bg-white dark:bg-obsidian-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search PAY-1004, order, gateway..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
        >
          <option value="ALL">All Statuses</option>
          <option value="CAPTURED">CAPTURED</option>
          <option value="FAILED">FAILED</option>
          <option value="PENDING">PENDING</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900">
        <table className="w-full min-w-[660px] text-xs">
          <thead className="bg-slate-50 dark:bg-obsidian-950 text-slate-500">
            <tr>
              <th className="text-left p-3">Payment ID</th>
              <th className="text-left p-3">Order</th>
              <th className="text-left p-3">Customer</th>
              <th className="text-left p-3">Method / Gateway</th>
              <th className="text-right p-3">Amount</th>
              <th className="text-center p-3">Status</th>
              <th className="text-right p-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((p) => (
              <tr key={p.paymentId}>
                <td className="p-3 font-mono font-semibold text-cyanpulse-400">{p.paymentId}</td>
                <td className="p-3 font-mono">{p.orderId}</td>
                <td className="p-3">{p.customerName}</td>
                <td className="p-3">
                  {p.method} • {p.gateway}
                </td>
                <td className="p-3 text-right font-mono">₹{p.amount.toLocaleString('en-IN')}</td>
                <td className="p-3 text-center">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      p.status === 'CAPTURED'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : p.status === 'FAILED'
                        ? 'bg-rose-500/15 text-rose-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {p.status}
                  </span>
                </td>
                <td className="p-3 text-right">
                  <button
                    onClick={() => investigate(p.paymentId)}
                    className="px-2.5 py-1 rounded-lg bg-electric-500/15 text-electric-400 hover:bg-electric-500/25 font-semibold inline-flex items-center gap-1"
                  >
                    <Stethoscope className="w-3 h-3" /> Investigate
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-700 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                Payment Investigation: {selected.payment.paymentId}
              </div>
              <button onClick={() => setSelected(null)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-800 text-xs space-y-1.5">
              <div>
                <strong>Status:</strong> {selected.payment.status} ({selected.payment.failureCode || 'OK'})
              </div>
              <div>
                <strong>Reason:</strong> {selected.payment.failureReason || 'Captured successfully'}
              </div>
              {selected.payment.gatewayTrace && (
                <div className="font-mono text-[11px] text-amber-400">Trace: {selected.payment.gatewayTrace}</div>
              )}
              <div>
                <strong>Linked Order:</strong> {String(selected.order?.orderId || selected.payment.orderId)} (
                {String(selected.order?.status || 'N/A')})
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
