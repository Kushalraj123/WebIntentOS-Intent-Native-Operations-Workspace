import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Search, Filter, RefreshCw, Play, Pause, Stop,
  ChevronDown, ChevronUp, MoreHorizontal, Settings,
  Zap, Shield, Globe, Database, FileSpreadsheet, Cpu,
  Eye, Edit, Trash2, Copy, Download, Upload,
  ArrowRight, ArrowLeft, Plus, Minus, CheckCircle,
  XCircle, AlertTriangle, Info, HelpCircle, BarChart2,
  Activity, TrendingUp, TrendingDown, Clock, User,
  Cpu as CpuIcon, HardDrive, MemoryStick, Wifi
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, BarChart, Bar } from 'recharts';

interface PerformanceMetrics {
  integrationId: string;
  timeWindowHours: number;
  totalIntegrations: number;
  totalExecutions: number;
  overallSuccessRate: number;
  integrations: Record<string, {
    integrationId: string;
    timeWindowHours: number;
    executions: { total: number; successful: number; failed: number; successRate: number };
    verification: { passed: number; failed: number; rate: number };
    recovery: { successful: number; failed: number; rate: number };
    performance: {
      avgExecutionTimeMs: number;
      medianExecutionTimeMs: number;
      p95ExecutionTimeMs: number;
      avgUiInteractions: number;
      ocrUsageRate: number;
    };
  }>;
}

interface SystemOverview {
  timeWindowHours: number;
  totalIntegrations: number;
  totalExecutions: number;
  overallSuccessRate: number;
  integrations: Record<string, any>;
}

const TIME_WINDOWS = [
  { value: 1, label: 'Last Hour' },
  { value: 6, label: 'Last 6 Hours' },
  { value: 24, label: 'Last 24 Hours' },
  { value: 168, label: 'Last 7 Days' },
];

const COLORS = {
  electric: '#00D4FF',
  cyan: '#06B6D4',
  emerald: '#10B981',
  rose: '#F43F5E',
  yellow: '#F59E0B',
  purple: '#8B5CF6',
  orange: '#F97316',
};

export const PerformancePage: React.FC = () => {
  const { pushNotification } = useAuth();
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [overview, setOverview] = useState<SystemOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [timeWindow, setTimeWindow] = useState(1);
  const [selectedIntegration, setSelectedIntegration] = useState<string | null>(null);
  const [chartData, setChartData] = useState<Array<{ time: string; value: number; integration: string }>>([]);

  useEffect(() => {
    fetchMetrics();
  }, [timeWindow]);

  const fetchMetrics = async () => {
    setLoading(true);
    try {
      const [metricsRes, overviewRes] = await Promise.all([
        apiRequest<PerformanceMetrics>(`/integrations/performance?hours=${timeWindow}`),
        apiRequest<SystemOverview>(`/integrations/performance/overview?hours=${timeWindow}`),
      ]);
      setMetrics(metricsRes);
      setOverview(overviewRes);
    } catch (error) {
      pushNotification('Failed to load performance metrics', 'error');
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
  };

  const getIntegrationName = (id: string) => {
    if (!metrics) return id;
    const integration = Object.values(metrics.integrations).find(i => i.integrationId === id);
    return integration?.integrationId || id;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Performance Analytics</h1>
          <p className="text-slate-400 mt-1">Monitor integration performance, success rates, and execution metrics</p>
        </div>
        <div className="flex items-center gap-4">
          <select
            value={timeWindow}
            onChange={(e) => setTimeWindow(Number(e.target.value))}
            className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            {TIME_WINDOWS.map(w => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
          <button
            onClick={fetchMetrics}
            disabled={loading}
            className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5 animate-pulse">
              <div className="h-4 bg-slate-800 rounded w-3/4 mb-3" />
              <div className="h-3 bg-slate-800 rounded w-1/2 mb-2" />
              <div className="h-3 bg-slate-800 rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : !overview ? (
        <div className="text-center py-12">
          <BarChart2 className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-white font-medium">No performance data available</h3>
          <p className="text-slate-400 mt-1">Execute some workflows to generate metrics</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-400">Total Integrations</p>
                  <p className="text-3xl font-bold text-white">{overview.totalIntegrations}</p>
                </div>
                <div className="p-3 bg-electric-500/20 rounded-xl">
                  <Activity className="w-6 h-6 text-electric-400" />
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-400">Total Executions</p>
                  <p className="text-3xl font-bold text-white">{overview.totalExecutions.toLocaleString()}</p>
                </div>
                <div className="p-3 bg-cyan-500/20 rounded-xl">
                  <Zap className="w-6 h-6 text-cyan-400" />
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-400">Overall Success Rate</p>
                  <p className="text-3xl font-bold text-emerald-400">{(overview.overallSuccessRate * 100).toFixed(1)}%</p>
                </div>
                <div className="p-3 bg-emerald-500/20 rounded-xl">
                  <CheckCircle className="w-6 h-6 text-emerald-400" />
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.25 }}
              className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-400">Time Window</p>
                  <p className="text-3xl font-bold text-white">{TIME_WINDOWS.find(w => w.value === timeWindow)?.label}</p>
                </div>
                <div className="p-3 bg-purple-500/20 rounded-xl">
                  <Clock className="w-6 h-6 text-purple-400" />
                </div>
              </div>
            </motion.div>
          </div>

          {metrics && Object.keys(metrics.integrations).length > 0 && (
            <>
              <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-6">
                <h2 className="text-xl font-bold text-white mb-4">Integration Performance Comparison</h2>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={Object.entries(metrics.integrations).map(([id, data]) => ({
                        name: id.length > 15 ? id.substring(0, 15) + '...' : id,
                        successRate: (data.executions.successRate * 100).toFixed(1),
                        avgTime: data.performance.avgExecutionTimeMs,
                        executions: data.executions.total,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: '8px',
                          color: '#fff',
                        }}
                      />
                      <Bar dataKey="successRate" fill="url(#colorSuccess)" radius={[4, 4, 0, 0]} />
                      <defs>
                        <linearGradient id="colorSuccess" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.electric} stopOpacity={0.8} />
                          <stop offset="95%" stopColor={COLORS.electric} stopOpacity={0.2} />
                        </linearGradient>
                      </defs>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-6">
                <h2 className="text-xl font-bold text-white mb-4">Execution Time Comparison</h2>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={Object.entries(metrics.integrations).map(([id, data]) => ({
                        name: id.length > 15 ? id.substring(0, 15) + '...' : id,
                        avgTime: data.performance.avgExecutionTimeMs,
                        medianTime: data.performance.medianExecutionTimeMs,
                        p95Time: data.performance.p95ExecutionTimeMs,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: '8px',
                          color: '#fff',
                        }}
                      />
                      <Bar dataKey="avgTime" fill="url(#colorAvg)" radius={[4, 4, 0, 0]} name="Avg" />
                      <Bar dataKey="medianTime" fill="url(#colorMedian)" radius={[4, 4, 0, 0]} name="Median" />
                      <Bar dataKey="p95Time" fill="url(#colorP95)" radius={[4, 4, 0, 0]} name="P95" />
                      <defs>
                        <linearGradient id="colorAvg" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.cyan} stopOpacity={0.8} />
                          <stop offset="95%" stopColor={COLORS.cyan} stopOpacity={0.2} />
                        </linearGradient>
                        <linearGradient id="colorMedian" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.purple} stopOpacity={0.8} />
                          <stop offset="95%" stopColor={COLORS.purple} stopOpacity={0.2} />
                        </linearGradient>
                        <linearGradient id="colorP95" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.orange} stopOpacity={0.8} />
                          <stop offset="95%" stopColor={COLORS.orange} stopOpacity={0.2} />
                        </linearGradient>
                      </defs>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </>
          )}

          {metrics && Object.keys(metrics.integrations).length > 0 && (
            <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-800 bg-slate-900/50">
                <h2 className="text-xl font-bold text-white">Detailed Integration Metrics</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="text-left text-xs text-slate-400 border-b border-slate-800 bg-slate-900/50">
                      <th className="p-4">Integration</th>
                      <th className="p-4">Executions</th>
                      <th className="p-4">Success Rate</th>
                      <th className="p-4">Avg Time</th>
                      <th className="p-4">P95 Time</th>
                      <th className="p-4">Verification Rate</th>
                      <th className="p-4">Recovery Rate</th>
                      <th className="p-4">UI Interactions</th>
                      <th className="p-4">OCR Usage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(metrics.integrations).map(([id, data]) => (
                      <tr key={id} className="border-b border-slate-800/50 hover:bg-slate-900/50">
                        <td className="p-4 font-mono text-sm text-white">{id}</td>
                        <td className="p-4 text-sm">{data.executions.total}</td>
                        <td className="p-4">
                          <div className="flex items-center gap-2">
                            <div className="w-24 h-2 bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all duration-300 ${
                                  data.executions.successRate > 0.9 ? 'bg-emerald-500' :
                                  data.executions.successRate > 0.7 ? 'bg-yellow-500' : 'bg-rose-500'
                                }`}
                                style={{ width: `${data.executions.successRate * 100}%` }}
                              />
                            </div>
                            <span className="text-sm font-medium">
                              {(data.executions.successRate * 100).toFixed(1)}%
                            </span>
                          </div>
                        </td>
                        <td className="p-4 text-sm">{formatDuration(data.performance.avgExecutionTimeMs)}</td>
                        <td className="p-4 text-sm">{formatDuration(data.performance.p95ExecutionTimeMs)}</td>
                        <td className="p-4 text-sm">{(data.verification.rate * 100).toFixed(1)}%</td>
                        <td className="p-4 text-sm">{(data.recovery.rate * 100).toFixed(1)}%</td>
                        <td className="p-4 text-sm">{data.performance.avgUiInteractions.toFixed(1)}</td>
                        <td className="p-4 text-sm">{(data.performance.ocrUsageRate * 100).toFixed(1)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!metrics || Object.keys(metrics?.integrations || {}).length === 0 ? (
            <div className="text-center py-12">
              <Activity className="w-12 h-12 text-slate-600 mx-auto mb-4" />
              <h3 className="text-white font-medium">No execution data yet</h3>
              <p className="text-slate-400 mt-1">Run some workflows to see performance metrics</p>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
};