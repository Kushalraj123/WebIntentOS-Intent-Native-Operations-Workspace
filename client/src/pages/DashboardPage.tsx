import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  Boxes,
  CreditCard,
  IndianRupee,
  ShoppingCart,
  Sparkles,
  Zap
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface OverviewResponse {
  kpis: {
    totalRevenue: number;
    totalOrders: number;
    pendingOrdersCount: number;
    totalCustomers: number;
    totalProducts: number;
    lowStockCount: number;
    failedPaymentsCount: number;
    paymentSuccessRate: number;
    workflowsExecuted: number;
    totalActionsSaved: number;
  };
  charts: {
    revenueByCategory: Array<{ category: string; revenue: number; units: number }>;
    monthlyRevenue: Array<{ month: string; revenue: number; orders: number }>;
  };
  recentWorkflows: Array<{
    workflowId: string;
    originalRequest: string;
    status: string;
    userRole: string;
    totalDurationMs: number;
  }>;
  recentAudits: Array<{
    auditId: string;
    actorEmail: string;
    actionId: string;
    status: string;
    message: string;
    timestamp: string;
  }>;
}

export const DashboardPage: React.FC = () => {
  const { theme } = useAuth();
  const isDark = theme === 'dark';
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<OverviewResponse>('/analytics/overview')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard.'));
  }, []);

  if (error) {
    return <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-sm text-rose-300">{error}</div>;
  }

  if (!data) {
    return <div className="text-sm text-slate-400 p-6">Loading operational metrics...</div>;
  }

  const { kpis, charts, recentWorkflows, recentAudits } = data;

  const cards = [
    { label: 'Captured Revenue', value: `₹${kpis.totalRevenue.toLocaleString('en-IN')}`, icon: IndianRupee, accent: 'text-emerald-400' },
    { label: 'Orders / Pending', value: `${kpis.totalOrders} / ${kpis.pendingOrdersCount}`, icon: ShoppingCart, accent: 'text-electric-400' },
    { label: 'Payment Success Rate', value: `${kpis.paymentSuccessRate}% (${kpis.failedPaymentsCount} failed)`, icon: CreditCard, accent: 'text-cyanpulse-400' },
    { label: 'Low-Stock SKUs', value: `${kpis.lowStockCount} / ${kpis.totalProducts}`, icon: Boxes, accent: 'text-amber-400' },
    { label: 'Intent Workflows Run', value: `${kpis.workflowsExecuted}`, icon: Activity, accent: 'text-violet-400' },
    { label: 'Actions Saved by Planner', value: `${kpis.totalActionsSaved}`, icon: Zap, accent: 'text-emerald-400' }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Operations Dashboard</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live database state shared across traditional navigation and the AI Intent Engine.
          </p>
        </div>
        <Link
          to="/app"
          className="px-3.5 py-2 rounded-xl bg-electric-600 hover:bg-electric-500 text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Open AI Command Center
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="p-4 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">{c.label}</span>
                <Icon className={`w-4 h-4 ${c.accent}`} />
              </div>
              <div className="text-base lg:text-lg font-bold font-mono">{c.value}</div>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold mb-4">Monthly Revenue Trend (INR)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.monthlyRevenue}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1E293B' : '#E2E8F0'} />
                <XAxis dataKey="month" stroke={isDark ? '#94A3B8' : '#475569'} fontSize={11} />
                <YAxis stroke={isDark ? '#94A3B8' : '#475569'} fontSize={11} />
                <Tooltip
                  formatter={(value: number) => [`₹${Number(value).toLocaleString('en-IN')}`, 'Revenue']}
                  contentStyle={{
                    backgroundColor: isDark ? '#0C111D' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    borderRadius: 10,
                    color: isDark ? '#F8FAFC' : '#0F172A',
                    fontSize: 12
                  }}
                  itemStyle={{ color: isDark ? '#60A5FA' : '#1D4ED8', fontWeight: 600 }}
                  labelStyle={{ color: isDark ? '#E2E8F0' : '#0F172A', fontWeight: 700 }}
                />
                <Area type="monotone" dataKey="revenue" stroke="#3B82F6" fillOpacity={1} fill="url(#revGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold mb-4">Revenue by Product Category</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.revenueByCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1E293B' : '#E2E8F0'} />
                <XAxis dataKey="category" stroke={isDark ? '#94A3B8' : '#475569'} fontSize={11} />
                <YAxis stroke={isDark ? '#94A3B8' : '#475569'} fontSize={11} />
                <Tooltip
                  formatter={(value: number) => [`₹${Number(value).toLocaleString('en-IN')}`, 'Revenue']}
                  contentStyle={{
                    backgroundColor: isDark ? '#0C111D' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    borderRadius: 10,
                    color: isDark ? '#F8FAFC' : '#0F172A',
                    fontSize: 12
                  }}
                  itemStyle={{ color: isDark ? '#22D3EE' : '#0E7490', fontWeight: 600 }}
                  labelStyle={{ color: isDark ? '#E2E8F0' : '#0F172A', fontWeight: 700 }}
                />
                <Bar dataKey="revenue" fill="#22D3EE" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Workflows & Audit Trail */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Intent Workflows</h2>
            <Link to="/workflows" className="text-xs text-electric-500 hover:underline">
              View Monitor
            </Link>
          </div>
          {recentWorkflows.length === 0 ? (
            <div className="text-xs text-slate-500 py-4 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" /> Execute an intent in the AI Command Center to see live runs here.
            </div>
          ) : (
            <div className="space-y-2">
              {recentWorkflows.map((wf) => (
                <div
                  key={wf.workflowId}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">"{wf.originalRequest}"</div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {wf.workflowId} • {wf.userRole} • {wf.totalDurationMs}ms
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-electric-500/15 text-electric-400">
                    {wf.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Recent Audit Trail</h2>
            <Link to="/history" className="text-xs text-electric-500 hover:underline">
              Full History
            </Link>
          </div>
          <div className="space-y-2">
            {recentAudits.map((a) => (
              <div
                key={a.auditId}
                className="p-3 rounded-xl bg-slate-50 dark:bg-obsidian-950 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-cyanpulse-400">{a.actionId}</span>
                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">{a.status}</span>
                </div>
                <div className="text-slate-600 dark:text-slate-300 mt-1">{a.message}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
