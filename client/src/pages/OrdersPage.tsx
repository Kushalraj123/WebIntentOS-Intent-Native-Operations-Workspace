import React, { useEffect, useState } from 'react';
import { Clock, Download, Search } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface Order {
  orderId: string;
  customerName: string;
  shippingCity: string;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  paymentId: string;
  createdAt: string;
}

const ORDER_STATUSES = ['PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'];

export const OrdersPage: React.FC = () => {
  const { hasPermission, pushNotification } = useAuth();
  const [items, setItems] = useState<Order[]>([]);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [error, setError] = useState('');

  const load = () => {
    apiRequest<{ items: Order[] }>(
      `/orders?search=${encodeURIComponent(search)}&status=${status}${overdueOnly ? '&overdueDays=7' : ''}`
    )
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load orders.'));
  };

  useEffect(() => {
    load();
  }, [search, status, overdueOnly]);

  const updateOrderStatus = async (orderId: string, nextStatus: string) => {
    try {
      await apiRequest(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      pushNotification(`Order ${orderId} updated to ${nextStatus}`, 'success');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update denied.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Orders Fulfillment</h1>
          <p className="text-xs text-slate-500">Order lifecycle management, overdue pending filter, and verified status mutations.</p>
        </div>
        <button
          onClick={() => downloadProtectedFile('/orders/export', 'orders.csv')}
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" /> Export CSV
        </button>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      <div className="flex flex-wrap items-center gap-3 bg-white dark:bg-obsidian-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, customer, payment ID..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
        >
          <option value="ALL">All Statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button
          onClick={() => setOverdueOnly((v) => !v)}
          className={`px-3 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 ${
            overdueOnly
              ? 'bg-amber-500/20 border-amber-500 text-amber-400'
              : 'border-slate-300 dark:border-slate-700 text-slate-500'
          }`}
        >
          <Clock className="w-3.5 h-3.5" /> Pending &gt; 7 Days
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900">
        <table className="w-full min-w-[660px] text-xs">
          <thead className="bg-slate-50 dark:bg-obsidian-950 text-slate-500">
            <tr>
              <th className="text-left p-3">Order ID</th>
              <th className="text-left p-3">Customer</th>
              <th className="text-left p-3">City</th>
              <th className="text-left p-3">Payment</th>
              <th className="text-right p-3">Amount</th>
              <th className="text-left p-3">Date</th>
              <th className="text-left p-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((o) => (
              <tr key={o.orderId}>
                <td className="p-3 font-mono font-semibold text-electric-400">{o.orderId}</td>
                <td className="p-3 font-medium">{o.customerName}</td>
                <td className="p-3">{o.shippingCity}</td>
                <td className="p-3 font-mono">
                  {o.paymentId} ({o.paymentStatus})
                </td>
                <td className="p-3 text-right font-mono">₹{o.totalAmount.toLocaleString('en-IN')}</td>
                <td className="p-3 font-mono text-slate-400">{new Date(o.createdAt).toLocaleDateString()}</td>
                <td className="p-3">
                  {hasPermission('orders:write') ? (
                    <select
                      value={o.status}
                      onChange={(e) => updateOrderStatus(o.orderId, e.target.value)}
                      className="px-2 py-1 rounded bg-slate-100 dark:bg-obsidian-950 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold"
                    >
                      {ORDER_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-[10px] font-bold">
                      {o.status}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
