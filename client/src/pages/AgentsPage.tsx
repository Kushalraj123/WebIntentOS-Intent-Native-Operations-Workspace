import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Wifi, WifiOff, Cpu, HardDrive, MemoryStick, Monitor,
  Play, Pause, RefreshCw, Trash2, Edit, Eye,
  AlertTriangle, CheckCircle, XCircle, Zap, Shield,
  Search, Filter, ChevronDown, ChevronUp, MoreHorizontal,
  Download, Upload, Terminal, Square
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface DesktopAgent {
  agentId: string;
  deviceId: string;
  deviceName: string;
  os: string;
  osVersion: string;
  agentVersion: string;
  status: 'online' | 'offline' | 'busy' | 'error';
  lastHeartbeat: string;
  connectedIntegrations: string[];
  detectedApplications: Array<{
    _id: string;
    name: string;
    displayName: string;
    category: string;
    version?: string;
    executableName?: string;
    windowTitles: string[];
    supportedMethods: string[];
    isActive: boolean;
    lastDetected?: string;
  }>;
  currentTask?: {
    workflowId: string;
    actionId: string;
    startedAt: string;
    progress: number;
  };
  capabilities: {
    uiAutomation: boolean;
    accessibility: boolean;
    ocr: boolean;
    computerVision: boolean;
    screenshot: boolean;
  };
  resourceUsage: {
    cpuPercent: number;
    memoryMb: number;
    diskMb: number;
  };
  registeredAt: string;
  lastSeenAt: string;
}

interface AutomationTask {
  taskId: string;
  workflowId: string;
  actionId: string;
  integrationId: string;
  input: Record<string, unknown>;
  targetApplication: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  timeoutMs: number;
  retryPolicy: { maxRetries: number; backoffMs: number };
  verificationRequired: boolean;
  assignedAgentId?: string;
  status: 'queued' | 'assigned' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
  result?: any;
  error?: string;
  createdAt: string;
  assignedAt?: string;
  startedAt?: string;
  completedAt?: string;
  progress: number;
}

const STATUS_COLORS = {
  online: 'bg-emerald-500',
  offline: 'bg-slate-500',
  busy: 'bg-yellow-500',
  error: 'bg-rose-500',
};

const STATUS_LABELS = {
  online: 'Online',
  offline: 'Offline',
  busy: 'Busy',
  error: 'Error',
};

const TASK_STATUS_COLORS = {
  queued: 'bg-slate-500',
  assigned: 'bg-blue-500',
  running: 'bg-yellow-500',
  paused: 'bg-orange-500',
  completed: 'bg-emerald-500',
  failed: 'bg-rose-500',
  cancelled: 'bg-slate-500',
};

export const AgentsPage: React.FC = () => {
  const { pushNotification } = useAuth();
  const [agents, setAgents] = useState<DesktopAgent[]>([]);
  const [tasks, setTasks] = useState<AutomationTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'agents' | 'tasks'>('agents');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online' | 'offline' | 'busy' | 'error'>('all');
  const [selectedAgent, setSelectedAgent] = useState<DesktopAgent | null>(null);
  const [showAgentDetail, setShowAgentDetail] = useState(false);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    try {
      const [agentsRes, tasksRes] = await Promise.all([
        apiRequest<{ agents: DesktopAgent[] }>('/integrations/agents'),
        apiRequest<{ tasks: AutomationTask[] }>('/integrations/tasks?limit=50'),
      ]);
      setAgents(agentsRes.agents);
      setTasks(tasksRes.tasks);
    } catch (error) {
      pushNotification('Failed to load agent data', 'error');
    } finally {
      setLoading(false);
    }
  };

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

  const formatUptime = (registeredAt: string) => {
    const diff = Date.now() - new Date(registeredAt).getTime();
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    return `${days}d ${hours}h`;
  };

  const filteredAgents = agents.filter(agent => {
    const matchesSearch = agent.deviceName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.agentId.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || agent.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredTasks = tasks.filter(task => {
    const matchesSearch = task.taskId.toLowerCase().includes(searchQuery.toLowerCase()) ||
      task.workflowId.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Desktop Agent Management</h1>
          <p className="text-slate-400 mt-1">Monitor and manage WebIntentOS local automation agents</p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      <div className="flex gap-2 bg-obsidian-900/90 border border-slate-800 rounded-lg p-1">
        <button
          onClick={() => setActiveTab('agents')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === 'agents'
              ? 'bg-electric-500/20 text-electric-400'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Agents ({agents.length})
        </button>
        <button
          onClick={() => setActiveTab('tasks')}
          className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
            activeTab === 'tasks'
              ? 'bg-electric-500/20 text-electric-400'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          Tasks ({tasks.length})
        </button>
      </div>

      {activeTab === 'agents' && (
        <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
              <input
                type="text"
                placeholder="Search agents..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
            >
              <option value="all">All Status</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="busy">Busy</option>
              <option value="error">Error</option>
            </select>
          </div>
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row gap-4 mb-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
              <input
                type="text"
                placeholder="Search tasks..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
              />
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5 animate-pulse">
              <div className="h-4 bg-slate-800 rounded w-3/4 mb-3" />
              <div className="h-3 bg-slate-800 rounded w-1/2 mb-2" />
              <div className="h-3 bg-slate-800 rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : activeTab === 'agents' && filteredAgents.length === 0 ? (
        <div className="text-center py-12">
          <Terminal className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-white font-medium">No agents found</h3>
          <p className="text-slate-400 mt-1">Deploy the WebIntentOS Local Agent on Windows workstations</p>
        </div>
      ) : activeTab === 'tasks' && filteredTasks.length === 0 ? (
        <div className="text-center py-12">
          <Square className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-white font-medium">No tasks found</h3>
          <p className="text-slate-400 mt-1">Automation tasks will appear here when workflows execute</p>
        </div>
      ) : activeTab === 'agents' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredAgents.map(agent => (
            <motion.div
              key={agent.agentId}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5 hover:border-electric-500/50 transition-colors group"
              onClick={() => { setSelectedAgent(agent); setShowAgentDetail(true); }}
            >
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-slate-800">
                    <Monitor className="w-5 h-5 text-electric-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">{agent.deviceName}</h3>
                    <p className="text-xs text-slate-400">{agent.agentId}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${STATUS_COLORS[agent.status]}`} />
                  <span className="text-xs text-slate-400 capitalize">{STATUS_LABELS[agent.status]}</span>
                </div>
              </div>

              <div className="space-y-2 mb-4">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Cpu className="w-3 h-3" />
                  <span>CPU: {agent.resourceUsage.cpuPercent.toFixed(1)}%</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <MemoryStick className="w-3 h-3" />
                  <span>RAM: {agent.resourceUsage.memoryMb.toFixed(0)} MB</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <HardDrive className="w-3 h-3" />
                  <span>Disk: {agent.resourceUsage.diskMb.toFixed(0)} MB</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Shield className="w-3 h-3" />
                  <span>Version: {agent.agentVersion}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Zap className="w-3 h-3" />
                  <span>Last seen: {formatTimeAgo(agent.lastHeartbeat)}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Download className="w-3 h-3" />
                  <span>Registered: {formatUptime(agent.registeredAt)}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 mb-4">
                {agent.capabilities.uiAutomation && <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">UI Automation</span>}
                {agent.capabilities.accessibility && <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">Accessibility</span>}
                {agent.capabilities.ocr && <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">OCR</span>}
                {agent.capabilities.computerVision && <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">CV</span>}
                {agent.capabilities.screenshot && <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">Screenshot</span>}
              </div>

              {agent.currentTask && (
                <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-yellow-400">Running Task</span>
                    <span className="text-slate-400">{Math.round(agent.currentTask.progress * 100)}%</span>
                  </div>
                  <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-yellow-500 transition-all duration-300"
                      style={{ width: `${agent.currentTask.progress * 100}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-400 mt-1 truncate">{agent.currentTask.actionId}</p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-800">
                <p className="text-xs text-slate-500 mb-2">
                  {agent.detectedApplications.length} applications detected
                </p>
                <div className="flex flex-wrap gap-1">
                  {agent.detectedApplications.slice(0, 3).map(app => (
                    <span key={app._id} className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">
                      {app.displayName}
                    </span>
                  ))}
                  {agent.detectedApplications.length > 3 && (
                    <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-400 rounded">
                      +{agent.detectedApplications.length - 3} more
                    </span>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="text-left text-xs text-slate-400 border-b border-slate-800">
                <th className="pb-3 px-4">Task ID</th>
                <th className="pb-3 px-4">Workflow</th>
                <th className="pb-3 px-4">Action</th>
                <th className="pb-3 px-4">Agent</th>
                <th className="pb-3 px-4">Status</th>
                <th className="pb-3 px-4">Progress</th>
                <th className="pb-3 px-4">Created</th>
              </tr>
            </thead>
            <tbody>
              {filteredTasks.map(task => (
                <tr key={task.taskId} className="border-b border-slate-800/50 hover:bg-slate-900/50">
                  <td className="py-3 px-4 font-mono text-sm">{task.taskId}</td>
                  <td className="py-3 px-4 text-sm">{task.workflowId}</td>
                  <td className="py-3 px-4 text-sm font-mono">{task.actionId}</td>
                  <td className="py-3 px-4 text-sm text-slate-400">{task.assignedAgentId || 'Unassigned'}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 text-xs font-medium rounded ${TASK_STATUS_COLORS[task.status]}`}>
                      {task.status}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <div className="w-24 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-electric-500 transition-all duration-300"
                        style={{ width: `${task.progress * 100}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-3 px-4 text-sm text-slate-400">{formatTimeAgo(task.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AnimatePresence>
        {showAgentDetail && selectedAgent && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowAgentDetail(false)}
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
                  <h2 className="text-xl font-bold text-white">{selectedAgent.deviceName}</h2>
                  <p className="text-slate-400">{selectedAgent.agentId} • {selectedAgent.deviceId}</p>
                </div>
                <button
                  onClick={() => setShowAgentDetail(false)}
                  className="p-2 text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="grid gap-6">
                <div className="grid sm:grid-cols-4 gap-4">
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-slate-400 mb-1">
                      <Cpu className="w-4 h-4" />
                      <span>CPU Usage</span>
                    </div>
                    <div className="text-2xl font-bold text-white">{selectedAgent.resourceUsage.cpuPercent.toFixed(1)}%</div>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-slate-400 mb-1">
                      <MemoryStick className="w-4 h-4" />
                      <span>Memory</span>
                    </div>
                    <div className="text-2xl font-bold text-white">{(selectedAgent.resourceUsage.memoryMb / 1024).toFixed(1)} GB</div>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-slate-400 mb-1">
                      <HardDrive className="w-4 h-4" />
                      <span>Disk</span>
                    </div>
                    <div className="text-2xl font-bold text-white">{(selectedAgent.resourceUsage.diskMb / 1024).toFixed(1)} GB</div>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="flex items-center gap-2 text-slate-400 mb-1">
                      <Shield className="w-4 h-4" />
                      <span>Version</span>
                    </div>
                    <div className="text-2xl font-bold text-white">{selectedAgent.agentVersion}</div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">Capabilities</h3>
                  <div className="flex flex-wrap gap-2">
                    <span className={`px-3 py-1 rounded-lg ${selectedAgent.capabilities.uiAutomation ? 'bg-electric-500/20 text-electric-400' : 'bg-slate-800 text-slate-500'}`}>
                      UI Automation
                    </span>
                    <span className={`px-3 py-1 rounded-lg ${selectedAgent.capabilities.accessibility ? 'bg-cyan-500/20 text-cyan-400' : 'bg-slate-800 text-slate-500'}`}>
                      Accessibility
                    </span>
                    <span className={`px-3 py-1 rounded-lg ${selectedAgent.capabilities.ocr ? 'bg-purple-500/20 text-purple-400' : 'bg-slate-800 text-slate-500'}`}>
                      OCR
                    </span>
                    <span className={`px-3 py-1 rounded-lg ${selectedAgent.capabilities.computerVision ? 'bg-violet-500/20 text-violet-400' : 'bg-slate-800 text-slate-500'}`}>
                      Computer Vision
                    </span>
                    <span className={`px-3 py-1 rounded-lg ${selectedAgent.capabilities.screenshot ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-500'}`}>
                      Screenshot
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-white mb-4">Detected Applications ({selectedAgent.detectedApplications.length})</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {selectedAgent.detectedApplications.map(app => (
                      <div key={app._id} className="bg-slate-800/50 rounded-lg p-3 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-1.5 rounded bg-slate-700">
                            <Square className="w-4 h-4 text-electric-400" />
                          </div>
                          <div>
                            <p className="font-medium text-white">{app.displayName}</p>
                            <p className="text-xs text-slate-400">{app.category} • {app.executableName || 'N/A'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${app.isActive ? 'bg-emerald-500' : 'bg-slate-500'}`} />
                          <span className="text-xs text-slate-400">{app.supportedMethods.join(', ')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {selectedAgent.currentTask && (
                  <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
                    <h3 className="text-lg font-semibold text-white mb-3 flex items-center gap-2">
                      <Zap className="w-5 h-5 text-yellow-400" />
                      Current Task
                    </h3>
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Workflow</span>
                        <span className="font-mono text-white">{selectedAgent.currentTask.workflowId}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Action</span>
                        <span className="font-mono text-white">{selectedAgent.currentTask.actionId}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Progress</span>
                        <span className="text-white">{Math.round(selectedAgent.currentTask.progress * 100)}%</span>
                      </div>
                      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-yellow-500 transition-all duration-300"
                          style={{ width: `${selectedAgent.currentTask.progress * 100}%` }}
                        />
                      </div>
                    </div>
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