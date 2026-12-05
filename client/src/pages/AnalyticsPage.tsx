import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const PIE_COLORS = ['#3B82F6', '#06B6D4', '#10B981', '#F59E0B'];

export const AnalyticsPage: React.FC = () => {
  const { theme } = useAuth();
  const isDark = theme === 'dark';
  const [data, setData] = useState<{
    kpis: Record<string, number>;
    charts: {
      revenueByCategory: Array<{ category: string; revenue: number; units: number }>;
      paymentMethods: Array<{ method: string; count: number; amount: number }>;
      topProducts: Array<{ productId: string; name: string; totalRevenue: number; totalSalesUnits: number }>;
    };
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest<typeof data>('/analytics/overview')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Analytics restricted or unavailable.'));
  }, []);

  if (error) return <div className="p-4 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>;
  if (!data) return <div className="p-6 text-xs text-slate-400">Loading analytics...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold">Business & Intent Efficiency Analytics</h1>
        <p className="text-xs text-slate-500">Live aggregations across products, payment channels, and workflow optimization savings.</p>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold mb-4">Units Sold by Category</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.revenueByCategory}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#1E293B' : '#E2E8F0'} />
                <XAxis dataKey="category" stroke={isDark ? '#94A3B8' : '#475569'} fontSize={11} />
                <YAxis stroke={isDark ? '#94A3B8' : '#475569'} fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0C111D' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    borderRadius: 10,
                    color: isDark ? '#F8FAFC' : '#0F172A',
                    fontSize: 12
                  }}
                  itemStyle={{ color: isDark ? '#60A5FA' : '#1D4ED8', fontWeight: 600 }}
                  labelStyle={{ color: isDark ? '#E2E8F0' : '#0F172A', fontWeight: 700, marginBottom: 4 }}
                />
                <Bar dataKey="units" fill="#3B82F6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-bold mb-4">Payment Volume by Method</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.paymentMethods}
                  dataKey="amount"
                  nameKey="method"
                  cx="50%"
                  cy="45%"
                  innerRadius={42}
                  outerRadius={68}
                  paddingAngle={3}
                  label={({ amount }) => `₹${Number(amount).toLocaleString('en-IN')}`}
                  labelLine={{ stroke: isDark ? '#64748B' : '#94A3B8' }}
                >
                  {data.charts.paymentMethods.map((_, idx) => (
                    <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Legend verticalAlign="bottom" height={28} wrapperStyle={{ fontSize: 12, color: isDark ? '#CBD5E1' : '#334155' }} />
                <Tooltip
                  formatter={(value: number, name: string) => [`₹${Number(value).toLocaleString('en-IN')}`, name]}
                  contentStyle={{
                    backgroundColor: isDark ? '#0C111D' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#CBD5E1',
                    borderRadius: 10,
                    color: isDark ? '#F8FAFC' : '#0F172A',
                    fontSize: 12
                  }}
                  itemStyle={{ color: isDark ? '#F8FAFC' : '#0F172A', fontWeight: 600 }}
                  labelStyle={{ color: isDark ? '#94A3B8' : '#475569', fontWeight: 700 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-white dark:bg-obsidian-900 border border-slate-200 dark:border-slate-800">
        <h2 className="text-sm font-bold mb-3">Top 5 Revenue-Generating Products</h2>
        <div className="space-y-2">
          {data.charts.topProducts.map((p) => (
            <div key={p.productId} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-obsidian-950 text-xs">
              <div className="min-w-0">
                <span className="font-mono text-electric-400 mr-2">{p.productId}</span>
                <span className="font-medium">{p.name}</span>
              </div>
              <div className="font-mono text-emerald-400 shrink-0">
                ₹{p.totalRevenue.toLocaleString('en-IN')} ({p.totalSalesUnits} units)
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
