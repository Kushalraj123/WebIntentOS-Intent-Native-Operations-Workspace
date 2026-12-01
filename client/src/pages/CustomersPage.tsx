import React, { useEffect, useState } from 'react';
import { Download, Plus, Search } from 'lucide-react';
import { apiRequest, downloadProtectedFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface Customer {
  customerId: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  tier: string;
  totalOrders: number;
  totalSpent: number;
}

export const CustomersPage: React.FC = () => {
  const { hasPermission, pushNotification } = useAuth();
  const [items, setItems] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('ALL');
  const [minSpend, setMinSpend] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', city: '', tier: 'STANDARD' });
  const [error, setError] = useState('');

  const load = () => {
    apiRequest<{ items: Customer[] }>(
      `/customers?search=${encodeURIComponent(search)}&tier=${tier}&minSpend=${encodeURIComponent(minSpend)}`
    )
      .then((res) => setItems(res.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load customers.'));
  };

  useEffect(() => {
    load();
  }, [search, tier, minSpend]);

  const createCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/customers', { method: 'POST', body: JSON.stringify(form) });
      setModalOpen(false);
      setForm({ name: '', email: '', phone: '', city: '', tier: 'STANDARD' });
      pushNotification('Customer record created.', 'success');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create customer.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Customers</h1>
          <p className="text-xs text-slate-500">Customer directory, lifetime spend filtering, and CSV export.</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => downloadProtectedFile('/customers/export', 'customers.csv')}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          {hasPermission('customers:write') && (
            <button
              onClick={() => setModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-electric-600 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Customer
            </button>
          )}
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      <div className="grid sm:grid-cols-3 gap-3 bg-white dark:bg-obsidian-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, email, city..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
          />
        </div>
        <select
          value={tier}
          onChange={(e) => setTier(e.target.value)}
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
        >
          <option value="ALL">All Tiers</option>
          <option value="PLATINUM">PLATINUM</option>
          <option value="GOLD">GOLD</option>
          <option value="SILVER">SILVER</option>
          <option value="STANDARD">STANDARD</option>
        </select>
        <input
          type="number"
          value={minSpend}
          onChange={(e) => setMinSpend(e.target.value)}
          placeholder="Min Spend ₹ (e.g. 10000)"
          className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800"
        />
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-obsidian-900">
        <table className="w-full min-w-[600px] text-xs">
          <thead className="bg-slate-50 dark:bg-obsidian-950 text-slate-500">
            <tr>
              <th className="text-left p-3">ID</th>
              <th className="text-left p-3">Customer</th>
              <th className="text-left p-3">City</th>
              <th className="text-center p-3">Tier</th>
              <th className="text-right p-3">Orders</th>
              <th className="text-right p-3">Total Spent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((c) => (
              <tr key={c.customerId}>
                <td className="p-3 font-mono text-electric-400">{c.customerId}</td>
                <td className="p-3">
                  <div className="font-medium">{c.name}</div>
                  <div className="text-[11px] text-slate-400">{c.email}</div>
                </td>
                <td className="p-3">{c.city}</td>
                <td className="p-3 text-center">
                  <span className="px-2 py-0.5 rounded bg-cyanpulse-500/15 text-cyanpulse-400 text-[10px] font-bold">
                    {c.tier}
                  </span>
                </td>
                <td className="p-3 text-right font-mono">{c.totalOrders}</td>
                <td className="p-3 text-right font-mono text-emerald-400">₹{c.totalSpent.toLocaleString('en-IN')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={createCustomer}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-700 p-5 space-y-3"
          >
            <h2 className="text-base font-bold">Add Customer</h2>
            <input
              required
              placeholder="Full Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              />
              <input
                required
                placeholder="City"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-obsidian-950 border border-slate-700"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-3 py-1.5 text-xs rounded-lg border border-slate-700">
                Cancel
              </button>
              <button type="submit" className="px-4 py-1.5 text-xs rounded-lg bg-electric-600 text-white font-semibold">
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
