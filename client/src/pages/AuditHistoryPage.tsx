import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Filter, RefreshCw, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  Download, Eye, Shield, CheckCircle, XCircle,
  AlertTriangle, Info, HelpCircle, Clock, User,
  FileText, Database, Globe, Zap, Settings,
  Filter as FilterIcon, Calendar, Trash2
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface AuditLog {
  _id: string;
  auditId: string;
  workflowId?: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  actionId: string;
  resourceType: string;
  resourceId?: string;
  status: 'SUCCESS' | 'FAILED' | 'VERIFIED' | 'BLOCKED' | 'APPROVAL_REQUESTED' | 'CLARIFICATION_REQUESTED';
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
  verificationPassed: boolean;
  idempotencyKey?: string;
  ipAddress: string;
  message: string;
  timestamp: string;
}

interface AuditStats {
  totalLogs: number;
  byStatus: Record<string, number>;
  byAction: Record<string, number>;
  byActor: Record<string, number>;
  verificationRate: number;
}

const STATUS_COLORS = {
  SUCCESS: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
  FAILED: 'bg-rose-500/20 text-rose-400 border-rose-500/40',
  VERIFIED: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40',
  BLOCKED: 'bg-rose-500/20 text-rose-400 border-rose-500/40',
  APPROVAL_REQUESTED: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  CLARIFICATION_REQUESTED: 'bg-blue-500/20 text-blue-400 border-blue-500/40',
};

const STATUS_ICONS = {
  SUCCESS: CheckCircle,
  FAILED: XCircle,
  VERIFIED: Shield,
  BLOCKED: AlertTriangle,
  APPROVAL_REQUESTED: HelpCircle,
  CLARIFICATION_REQUESTED: Info,
};

const StatusIcon: React.FC<{ status: keyof typeof STATUS_ICONS; className?: string }> = ({ status, className }) => {
  const Icon = STATUS_ICONS[status];
  return <Icon className={className} />;
};

export const AuditHistoryPage: React.FC = () => {
  const { pushNotification } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [stats, setStats] = useState<AuditStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'SUCCESS' | 'FAILED' | 'VERIFIED' | 'BLOCKED' | 'APPROVAL_REQUESTED' | 'CLARIFICATION_REQUESTED'>('all');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [actorFilter, setActorFilter] = useState<string>('all');
  const [resourceFilter, setResourceFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(50);
  const [totalPages, setTotalPages] = useState(1);
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    fetchLogs();
  }, [page, statusFilter, actionFilter, actorFilter, resourceFilter, dateFrom, dateTo]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
      });
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (actionFilter !== 'all') params.append('action', actionFilter);
      if (actorFilter !== 'all') params.append('actor', actorFilter);
      if (resourceFilter !== 'all') params.append('resource', resourceFilter);
      if (dateFrom) params.append('from', dateFrom);
      if (dateTo) params.append('to', dateTo);

      const [logsRes, statsRes] = await Promise.all([
        apiRequest<{ logs: AuditLog[]; total: number; pages: number }>(`/audit?${params}`),
        apiRequest<AuditStats>('/audit/stats'),
      ]);
      setLogs(logsRes.logs);
      setTotalPages(logsRes.pages);
      setStats(statsRes);
    } catch (error) {
      pushNotification('Failed to load audit logs', 'error');
    } finally {
      setLoading(false);
    }
  };

  const actions = [...new Set(logs.map(l => l.actionId).filter(Boolean))].sort();
  const actors = [...new Set(logs.map(l => l.actorEmail).filter(Boolean))].sort();
  const resources = [...new Set(logs.map(l => l.resourceType).filter(Boolean))].sort();

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleString();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Audit History</h1>
          <p className="text-slate-400 mt-1">Comprehensive audit trail of all system operations</p>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={() => pushNotification('Export feature coming soon', 'info')}
            className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            Export
          </button>
          <button
            onClick={fetchLogs}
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
            <p className="text-sm text-slate-400">Total Logs</p>
            <p className="text-3xl font-bold text-white">{stats.totalLogs.toLocaleString()}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Verified</p>
            <p className="text-3xl font-bold text-cyan-400">{(stats.verificationRate * 100).toFixed(1)}%</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Success</p>
            <p className="text-3xl font-bold text-emerald-400">{stats.byStatus.SUCCESS || 0}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Failed</p>
            <p className="text-3xl font-bold text-rose-400">{stats.byStatus.FAILED || 0}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5"
          >
            <p className="text-sm text-slate-400">Blocked</p>
            <p className="text-3xl font-bold text-yellow-400">{stats.byStatus.BLOCKED || 0}</p>
          </motion.div>
        </div>
      )}

      <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row gap-4 mb-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
            <input
              type="text"
              placeholder="Search audit logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="pl-10 pr-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
              />
            </div>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="pl-10 pr-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
              />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value as any); setPage(1); }}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Status</option>
            <option value="SUCCESS">Success</option>
            <option value="FAILED">Failed</option>
            <option value="VERIFIED">Verified</option>
            <option value="BLOCKED">Blocked</option>
            <option value="APPROVAL_REQUESTED">Approval Requested</option>
            <option value="CLARIFICATION_REQUESTED">Clarification Requested</option>
          </select>
          <select
            value={actionFilter}
            onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Actions</option>
            {actions.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select
            value={actorFilter}
            onChange={(e) => { setActorFilter(e.target.value); setPage(1); }}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Actors</option>
            {actors.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <select
            value={resourceFilter}
            onChange={(e) => { setResourceFilter(e.target.value); setPage(1); }}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Resources</option>
            {resources.map(r => <option key={r} value={r}>{r}</option>)}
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
      ) : logs.length === 0 ? (
        <div className="text-center py-12">
          <FileText className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-white font-medium">No audit logs found</h3>
          <p className="text-slate-400 mt-1">Audit logs will appear here as operations are performed</p>
        </div>
      ) : (
        <>
          <div className="space-y-3">
            {logs.map((log, index) => (
              <motion.div
                key={log._id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.02 }}
                className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4 hover:border-electric-500/50 transition-colors"
                onClick={() => { setSelectedLog(log); setShowDetail(true); }}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className={`p-2 rounded-lg ${STATUS_COLORS[log.status]} flex-shrink-0`}>
                      <StatusIcon status={log.status} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm text-white">{log.auditId}</span>
                        <span className={`px-2 py-0.5 text-[10px] font-medium rounded ${STATUS_COLORS[log.status]}`}>
                          {log.status}
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">
                          {log.actionId}
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">
                          {log.resourceType}
                        </span>
                        {log.verificationPassed && (
                          <span className="px-2 py-0.5 text-[10px] font-medium bg-emerald-500/20 text-emerald-400 rounded">
                            Verified
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-400 mt-1 truncate">{log.message}</p>
                      <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
                        <span>{log.actorEmail} ({log.actorRole})</span>
                        {log.resourceId && <span>Resource: {log.resourceId}</span>}
                        {log.ipAddress && <span>IP: {log.ipAddress}</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <span className={`w-3 h-3 rounded-full ${log.verificationPassed ? 'bg-emerald-500' : log.status === 'FAILED' || log.status === 'BLOCKED' ? 'bg-rose-500' : 'bg-slate-500'}`} />
                    <span className="text-xs text-slate-400">{formatTimeAgo(log.timestamp)}</span>
                    <Eye className="w-5 h-5 text-slate-500 hover:text-electric-400 cursor-pointer" />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 disabled:opacity-50"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-white px-4">Page {page} of {totalPages}</span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 disabled:opacity-50"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}

      <AnimatePresence>
        {showDetail && selectedLog && (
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
              className="bg-obsidian-900 border border-slate-800 rounded-2xl p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl font-bold text-white">Audit Log Details</h2>
                  <p className="text-slate-400">{selectedLog.auditId}</p>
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
                    <p className="text-sm text-slate-400">Audit ID</p>
                    <p className="font-mono text-white">{selectedLog.auditId}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Workflow ID</p>
                    <p className="font-mono text-white">{selectedLog.workflowId || 'N/A'}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Status</p>
                    <p className="font-mono text-white">{selectedLog.status}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Verification</p>
                    <p className="font-mono text-white">{selectedLog.verificationPassed ? 'Passed' : 'Failed'}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Action</p>
                    <p className="font-mono text-white">{selectedLog.actionId}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Resource Type</p>
                    <p className="font-mono text-white">{selectedLog.resourceType}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Resource ID</p>
                    <p className="font-mono text-white">{selectedLog.resourceId || 'N/A'}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">Idempotency Key</p>
                    <p className="font-mono text-white text-xs">{selectedLog.idempotencyKey || 'N/A'}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <p className="text-sm text-slate-400">IP Address</p>
                    <p className="font-mono text-white">{selectedLog.ipAddress}</p>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4 sm:col-span-2">
                    <p className="text-sm text-slate-400">Timestamp</p>
                    <p className="font-mono text-white">{new Date(selectedLog.timestamp).toLocaleString()}</p>
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-sm text-slate-400 mb-2">Actor</p>
                  <div className="flex items-center gap-4">
                    <div className="p-2 bg-slate-700 rounded-lg">
                      <User className="w-5 h-5 text-electric-400" />
                    </div>
                    <div>
                      <p className="font-medium text-white">{selectedLog.actorEmail}</p>
                      <p className="text-sm text-slate-400">{selectedLog.actorRole}</p>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <p className="text-sm text-slate-400 mb-2">Message</p>
                  <p className="text-white">{selectedLog.message}</p>
                </div>

                {(selectedLog.beforeState || selectedLog.afterState) && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    {selectedLog.beforeState && (
                      <div className="bg-slate-800/50 rounded-lg p-4">
                        <p className="text-sm text-slate-400 mb-2">Before State</p>
                        <pre className="text-xs text-slate-300 overflow-x-auto max-h-64 overflow-y-auto">
                          {JSON.stringify(selectedLog.beforeState, null, 2)}
                        </pre>
                      </div>
                    )}
                    {selectedLog.afterState && (
                      <div className="bg-slate-800/50 rounded-lg p-4">
                        <p className="text-sm text-slate-400 mb-2">After State</p>
                        <pre className="text-xs text-slate-300 overflow-x-auto max-h-64 overflow-y-auto">
                          {JSON.stringify(selectedLog.afterState, null, 2)}
                        </pre>
                      </div>
                    )}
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