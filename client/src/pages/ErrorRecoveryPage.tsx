import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Filter, RefreshCw, ChevronDown, ChevronUp,
  AlertTriangle, CheckCircle, XCircle, Info, HelpCircle,
  Clock, RotateCcw, ArrowUpRight, Eye, Edit,
  Terminal, Bug, Shield, Wifi, Cpu, HardDrive,
  Zap, AlertCircle, RefreshCcw
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface RecoveryEvent {
  eventId: string;
  workflowId: string;
  taskId?: string;
  integrationId: string;
  errorCategory: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  retryable: boolean;
  recoverable: boolean;
  suggestedStrategy: string;
  suggestedMethod?: string;
  requiresUserInput: boolean;
  userMessage: string;
  attemptCount: number;
  maxAttempts: number;
  success: boolean;
  timestamp: string;
  resolvedAt?: string;
  details: string;
}

interface RecoveryStats {
  totalEvents: number;
  byCategory: Record<string, number>;
  byStrategy: Record<string, number>;
  successRate: number;
  avgAttempts: number;
  activeRecoveries: number;
}

const SEVERITY_COLORS = {
  low: 'bg-blue-500/20 text-blue-400 border-blue-500/40',
  medium: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  high: 'bg-orange-500/20 text-orange-400 border-orange-500/40',
  critical: 'bg-rose-500/20 text-rose-400 border-rose-500/40',
};

const STRATEGY_ICONS = {
  retry: RotateCcw,
  switch_method: ArrowUpRight,
  user_clarification: HelpCircle,
  stop: XCircle,
  manual_fallback: Terminal,
  revalidate_state: RefreshCcw,
};

const StrategyIcon: React.FC<{ strategy: keyof typeof STRATEGY_ICONS; className?: string }> = ({ strategy, className }) => {
  const Icon = STRATEGY_ICONS[strategy];
  return <Icon className={className} />;
};

const STRATEGY_LABELS = {
  retry: 'Retry',
  switch_method: 'Switch Method',
  user_clarification: 'User Clarification',
  stop: 'Stop',
  manual_fallback: 'Manual Fallback',
  revalidate_state: 'Revalidate State',
};

const CATEGORY_LABELS: Record<string, string> = {
  application_not_responding: 'App Not Responding',
  unexpected_screen: 'Unexpected Screen',
  login_expired: 'Login Expired',
  network_failure: 'Network Failure',
  invalid_credentials: 'Invalid Credentials',
  missing_product: 'Missing Product',
  ambiguous_product: 'Ambiguous Product',
  ocr_confidence_low: 'OCR Confidence Low',
  ui_element_not_found: 'UI Element Not Found',
  permission_denied: 'Permission Denied',
  duplicate_action: 'Duplicate Action',
  verification_failure: 'Verification Failure',
  timeout: 'Timeout',
  rate_limited: 'Rate Limited',
  unknown: 'Unknown',
};

export const ErrorRecoveryPage: React.FC = () => {
  const { pushNotification } = useAuth();
  const [events, setEvents] = useState<RecoveryEvent[]>([]);
  const [stats, setStats] = useState<RecoveryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<'all' | 'low' | 'medium' | 'high' | 'critical'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [strategyFilter, setStrategyFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'success' | 'failed' | 'in_progress'>('all');
  const [selectedEvent, setSelectedEvent] = useState<RecoveryEvent | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [timeWindow, setTimeWindow] = useState(24);

  useEffect(() => {
    fetchData();
  }, [timeWindow]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [eventsRes, statsRes] = await Promise.all([
        apiRequest<{ events: RecoveryEvent[] }>(`/integrations/recovery/events?hours=${timeWindow}&limit=100`),
        apiRequest<RecoveryStats>(`/integrations/recovery/stats?hours=${timeWindow}`),
      ]);
      setEvents(eventsRes.events);
      setStats(statsRes);
    } catch (error) {
      pushNotification('Failed to load recovery data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const categories = [...new Set(events.map(e => e.errorCategory).filter(Boolean))].sort();

  const filteredEvents = events.filter(event => {
    const matchesSearch = event.workflowId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.integrationId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      event.userMessage.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesSeverity = severityFilter === 'all' || event.severity === severityFilter;
    const matchesCategory = categoryFilter === 'all' || event.errorCategory === categoryFilter;
    const matchesStrategy = strategyFilter === 'all' || event.suggestedStrategy === strategyFilter;
    const matchesStatus = statusFilter === 'all' ||
      (statusFilter === 'success' && event.success) ||
      (statusFilter === 'failed' && !event.success && event.attemptCount >= event.maxAttempts) ||
      (statusFilter === 'in_progress' && !event.success && event.attemptCount < event.maxAttempts);
    return matchesSearch && matchesSeverity && matchesCategory && matchesStrategy && matchesStatus;
  });

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    const diff = Date.now() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Error Recovery Center</h1>
          <p className="text-slate-400 mt-1">Monitor and analyze error recovery attempts across all integrations</p>
        </div>
        <div className="flex items-center gap-4">
          <select
            value={timeWindow}
            onChange={(e) => setTimeWindow(Number(e.target.value))}
            className="px-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value={1}>Last Hour</option>
            <option value={6}>Last 6 Hours</option>
            <option value={24}>Last 24 Hours</option>
            <option value={168}>Last 7 Days</option>
          </select>
          <button
            onClick={fetchData}
            disabled={loading}
            className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 flex items-center gap-2 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Total Events</p>
            <p className="text-3xl font-bold text-white">{stats.totalEvents}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Success Rate</p>
            <p className="text-3xl font-bold text-emerald-400">{(stats.successRate * 100).toFixed(1)}%</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Active Recoveries</p>
            <p className="text-3xl font-bold text-yellow-400">{stats.activeRecoveries}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Avg Attempts</p>
            <p className="text-3xl font-bold text-white">{stats.avgAttempts.toFixed(1)}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Categories</p>
            <p className="text-3xl font-bold text-white">{Object.keys(stats.byCategory).length}</p>
          </motion.div>
        </div>
      )}

      <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
            <input
              type="text"
              placeholder="Search recovery events..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
            />
          </div>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as any)}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Severity</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Categories</option>
            {categories.map(c => <option key={c} value={c}>{CATEGORY_LABELS[c] || c}</option>)}
          </select>
          <select
            value={strategyFilter}
            onChange={(e) => setStrategyFilter(e.target.value)}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Strategies</option>
            <option value="retry">Retry</option>
            <option value="switch_method">Switch Method</option>
            <option value="user_clarification">User Clarification</option>
            <option value="stop">Stop</option>
            <option value="manual_fallback">Manual Fallback</option>
            <option value="revalidate_state">Revalidate State</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Status</option>
            <option value="success">Resolved</option>
            <option value="failed">Failed</option>
            <option value="in_progress">In Progress</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4 animate-pulse">
              <div className="h-4 bg-slate-800 rounded w-1/4 mb-2" />
              <div className="h-3 bg-slate-800 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="text-center py-12">
          <Shield className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-white font-medium">No recovery events found</h3>
          <p className="text-slate-400 mt-1">Recovery events will appear here when errors occur during automation</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEvents.map((event, index) => (
            <motion.div
              key={event.eventId}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.02 }}
              className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4 hover:border-electric-500/50 transition-colors"
              onClick={() => { setSelectedEvent(event); setShowDetail(true); }}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className={`p-2 rounded-lg ${SEVERITY_COLORS[event.severity]} flex-shrink-0`}>
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm text-white">{event.workflowId}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-medium rounded ${SEVERITY_COLORS[event.severity]}`}>
                        {event.severity.toUpperCase()}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">
                        {CATEGORY_LABELS[event.errorCategory] || event.errorCategory}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-electric-500/20 text-electric-400 rounded">
                        {STRATEGY_LABELS[event.suggestedStrategy as keyof typeof STRATEGY_LABELS] || event.suggestedStrategy}
                      </span>
                      {event.requiresUserInput && (
                        <span className="px-2 py-0.5 text-[10px] font-medium bg-yellow-500/20 text-yellow-400 rounded">
                          User Input Required
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-400 mt-1 truncate">{event.userMessage}</p>
                    <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                      <span>Attempt {event.attemptCount}/{event.maxAttempts}</span>
                      <span>{event.success ? '✓ Resolved' : event.attemptCount >= event.maxAttempts ? '✗ Failed' : '⟳ In Progress'}</span>
                      <span>Integration: {event.integrationId}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <span className={`w-3 h-3 rounded-full ${event.success ? 'bg-emerald-500' : event.attemptCount >= event.maxAttempts ? 'bg-rose-500' : 'bg-yellow-500 animate-pulse'}`} />
                  <span className="text-xs text-slate-400">{formatTimeAgo(event.timestamp)}</span>
                  <Eye className="w-5 h-5 text-slate-500 hover:text-electric-400 cursor-pointer" />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {showDetail && selectedEvent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowDetail(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -20 }}
              className="bg-obsidian-900 border border-slate-800 rounded-2xl p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl font-bold text-white">Recovery Event Details</h2>
                  <p className="text-slate-400">{selectedEvent.eventId}</p>
                </div>
                <button
                  onClick={() => setShowDetail(false)}
                  className="p-2 text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-6">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Workflow ID</p>
                    <p className="font-mono text-white">{selectedEvent.workflowId}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Task ID</p>
                    <p className="font-mono text-white">{selectedEvent.taskId || 'N/A'}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Integration</p>
                    <p className="font-mono text-white">{selectedEvent.integrationId}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Timestamp</p>
                    <p className="font-mono text-white">{new Date(selectedEvent.timestamp).toLocaleString()}</p>
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-sm text-slate-400 mb-2">Error Category</p>
                  <div className="flex items-center gap-3">
                    <span className={`px-3 py-1 rounded-lg ${SEVERITY_COLORS[selectedEvent.severity]}`}>
                      {CATEGORY_LABELS[selectedEvent.errorCategory] || selectedEvent.errorCategory}
                    </span>
                    <span className={`px-3 py-1 rounded-lg ${SEVERITY_COLORS[selectedEvent.severity]}`}>
                      Severity: {selectedEvent.severity.toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-sm text-slate-400 mb-2">Suggested Recovery Strategy</p>
                  <div className="flex items-center gap-3">
                    <span className="px-3 py-1 rounded-lg bg-electric-500/20 text-electric-400 flex items-center gap-2">
                      <StrategyIcon strategy={selectedEvent.suggestedStrategy as keyof typeof STRATEGY_ICONS} className="w-4 h-4" />
                      {STRATEGY_LABELS[selectedEvent.suggestedStrategy as keyof typeof STRATEGY_LABELS] || selectedEvent.suggestedStrategy}
                    </span>
                    {selectedEvent.suggestedMethod && (
                      <span className="px-3 py-1 rounded-lg bg-cyan-500/20 text-cyan-400">
                        Target Method: {selectedEvent.suggestedMethod}
                      </span>
                    )}
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-sm text-slate-400 mb-2">Status</p>
                  <div className="flex items-center gap-4 flex-wrap">
                    <span className={`px-3 py-1 rounded-lg ${selectedEvent.success ? 'bg-emerald-500/20 text-emerald-400' : selectedEvent.attemptCount >= selectedEvent.maxAttempts ? 'bg-rose-500/20 text-rose-400' : 'bg-yellow-500/20 text-yellow-400'}`}>
                      {selectedEvent.success ? 'Resolved' : selectedEvent.attemptCount >= selectedEvent.maxAttempts ? 'Failed (Max Attempts)' : 'In Progress'}
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300">
                      Attempts: {selectedEvent.attemptCount} / {selectedEvent.maxAttempts}
                    </span>
                    {selectedEvent.requiresUserInput && (
                      <span className="px-3 py-1 rounded-lg bg-yellow-500/20 text-yellow-400">
                        Requires User Input
                      </span>
                    )}
                    <span className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300">
                      Retryable: {selectedEvent.retryable ? 'Yes' : 'No'}
                    </span>
                    <span className="px-3 py-1 rounded-lg bg-slate-800 text-slate-300">
                      Recoverable: {selectedEvent.recoverable ? 'Yes' : 'No'}
                    </span>
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-sm text-slate-400 mb-2">Error Details</p>
                  <p className="text-white">{selectedEvent.details}</p>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-sm text-slate-400 mb-2">User Message</p>
                  <p className="text-white">{selectedEvent.userMessage}</p>
                </div>

                {selectedEvent.resolvedAt && (
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400 mb-2">Resolved At</p>
                    <p className="font-mono text-white">{new Date(selectedEvent.resolvedAt).toLocaleString()}</p>
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};