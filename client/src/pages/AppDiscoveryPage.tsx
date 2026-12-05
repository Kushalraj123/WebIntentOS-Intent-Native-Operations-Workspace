import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Filter, RefreshCw, Eye, Monitor, MousePointer,
  Zap, Shield, Globe, Database, FileSpreadsheet, Cpu,
  ChevronDown, ChevronUp, MoreHorizontal, Download,
  CheckCircle, XCircle, AlertTriangle, Settings,
  Plus, Trash2, Edit, Copy, ExternalLink
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface ApplicationProfile {
  _id: string;
  name: string;
  displayName: string;
  category: string;
  version?: string;
  installedPath?: string;
  executableName?: string;
  windowTitles: string[];
  supportedMethods: string[];
  knownCapabilities: Array<{
    actionId: string;
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    outputDescription: string;
    requiredPermissions: string[];
    method: string;
  }>;
  lastDetected?: string;
  isActive: boolean;
  metadata: Record<string, unknown>;
  detectedByAgentId: string;
}

interface IntegrationMethod {
  value: string;
  label: string;
  description: string;
  requiresLocalAgent: boolean;
}

const METHOD_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  api: Globe,
  oauth: Shield,
  webhook: Zap,
  database: Database,
  browser_automation: Monitor,
  desktop_ui_automation: MousePointer,
  accessibility_automation: MousePointer,
  ocr_computer_vision: Eye,
  csv_excel: FileSpreadsheet,
  human_assisted: Cpu,
};

const METHOD_LABELS: Record<string, string> = {
  api: 'Direct API',
  oauth: 'OAuth Connector',
  webhook: 'Webhook',
  database: 'Database Access',
  browser_automation: 'Browser Automation',
  desktop_ui_automation: 'Desktop UI Automation',
  accessibility_automation: 'Accessibility Automation',
  ocr_computer_vision: 'OCR & Computer Vision',
  csv_excel: 'CSV/Excel',
  human_assisted: 'Human-Assisted',
};

const CATEGORY_COLORS: Record<string, string> = {
  'Productivity': 'bg-blue-500/20 text-blue-400 border-blue-500/40',
  'Communication': 'bg-green-500/20 text-green-400 border-green-500/40',
  'Browser': 'bg-purple-500/20 text-purple-400 border-purple-500/40',
  'Utilities': 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  'System': 'bg-orange-500/20 text-orange-400 border-orange-500/40',
  'Development': 'bg-pink-500/20 text-pink-400 border-pink-500/40',
  'Audio': 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
  'Video': 'bg-rose-500/20 text-rose-400 border-rose-500/40',
  'Graphics': 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40',
  'unknown': 'bg-slate-500/20 text-slate-400 border-slate-500/40',
};

export const AppDiscoveryPage: React.FC = () => {
  const { pushNotification } = useAuth();
  const [applications, setApplications] = useState<ApplicationProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');
  const [activeAgentFilter, setActiveAgentFilter] = useState<string>('all');
  const [selectedApp, setSelectedApp] = useState<ApplicationProfile | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [methods, setMethods] = useState<IntegrationMethod[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [appsRes, methodsRes] = await Promise.all([
        apiRequest<{ agents: Array<{ detectedApplications: ApplicationProfile[] }> }>('/integrations/agents'),
        apiRequest<{ methods: IntegrationMethod[] }>('/integrations/methods'),
      ]);
      
      const allApps = appsRes.agents.flatMap(a => a.detectedApplications);
      setApplications(allApps);
      setMethods(methodsRes.methods);
    } catch (error) {
      pushNotification('Failed to load applications', 'error');
    } finally {
      setLoading(false);
    }
  };

  const categories = [...new Set(applications.map(a => a.category).filter(Boolean))].sort();

  const filteredApplications = applications.filter(app => {
    const matchesSearch = app.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      app.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (app.executableName && app.executableName.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = categoryFilter === 'all' || app.category === categoryFilter;
    const matchesMethod = methodFilter === 'all' || app.supportedMethods.includes(methodFilter);
    const matchesAgent = activeAgentFilter === 'all' || app.detectedByAgentId === activeAgentFilter;
    return matchesSearch && matchesCategory && matchesMethod && matchesAgent;
  });

  const agents = [...new Set(applications.map(a => a.detectedByAgentId).filter(Boolean))];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Application Discovery</h1>
          <p className="text-slate-400 mt-1">Discover and catalog applications available for automation</p>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh Discovery
        </button>
      </div>

      <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
            <input
              type="text"
              placeholder="Search applications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Categories</option>
            {categories.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Methods</option>
            {methods.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
          <select
            value={activeAgentFilter}
            onChange={(e) => setActiveAgentFilter(e.target.value)}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Agents</option>
            {agents.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5 animate-pulse">
              <div className="h-4 bg-slate-800 rounded w-3/4 mb-3" />
              <div className="h-3 bg-slate-800 rounded w-1/2 mb-2" />
              <div className="h-3 bg-slate-800 rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="text-center py-12">
          <Monitor className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-white font-medium">No applications found</h3>
          <p className="text-slate-400 mt-1">Deploy the WebIntentOS Local Agent to discover installed applications</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredApplications.map(app => {
            const CategoryColor = CATEGORY_COLORS[app.category] || CATEGORY_COLORS.unknown;
            return (
              <motion.div
                key={app._id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5 hover:border-electric-500/50 transition-colors group"
                onClick={() => { setSelectedApp(app); setShowDetail(true); }}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${CategoryColor}`}>
                      <Monitor className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-white">{app.displayName}</h3>
                      <p className="text-xs text-slate-400">{app.category}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 text-[10px] font-medium rounded ${app.isActive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-500/20 text-slate-400'}`}>
                    {app.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="space-y-2 mb-4">
                  {app.version && (
                    <div className="text-xs text-slate-400">
                      <span className="font-medium">Version:</span> {app.version}
                    </div>
                  )}
                  {app.executableName && (
                    <div className="text-xs text-slate-400 font-mono">
                      {app.executableName}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1">
                    {app.supportedMethods.slice(0, 4).map(method => (
                      <span key={method} className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">
                        {METHOD_LABELS[method] || method}
                      </span>
                    ))}
                    {app.supportedMethods.length > 4 && (
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-400 rounded">
                        +{app.supportedMethods.length - 4} more
                      </span>
                    )}
                  </div>
                  {app.lastDetected && (
                    <div className="text-xs text-slate-500">
                      Last detected: {new Date(app.lastDetected).toLocaleDateString()}
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-800">
                  <p className="text-xs text-slate-500 mb-2">
                    {app.knownCapabilities.length} known capabilities
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {app.knownCapabilities.slice(0, 3).map(cap => (
                      <span key={cap.actionId} className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">
                        {cap.name}
                      </span>
                    ))}
                    {app.knownCapabilities.length > 3 && (
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-400 rounded">
                        +{app.knownCapabilities.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      <AnimatePresence>
        {showDetail && selectedApp && (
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
                  <h2 className="text-xl font-bold text-white">{selectedApp.displayName}</h2>
                  <p className="text-slate-400">{selectedApp.name} • {selectedApp.category}</p>
                </div>
                <button
                  onClick={() => setShowDetail(false)}
                  className="p-2 text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="grid gap-6">
                <div className="grid sm:grid-cols-4 gap-4">
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="text-slate-400 text-sm mb-1">Version</div>
                    <div className="font-bold text-white">{selectedApp.version || 'Unknown'}</div>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="text-slate-400 text-sm mb-1">Executable</div>
                    <div className="font-bold text-white font-mono text-sm">{selectedApp.executableName || 'N/A'}</div>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="text-slate-400 text-sm mb-1">Installed Path</div>
                    <div className="font-bold text-white text-sm truncate">{selectedApp.installedPath || 'Unknown'}</div>
                  </div>
                  <div className="bg-slate-800/50 rounded-lg p-4">
                    <div className="text-slate-400 text-sm mb-1">Last Detected</div>
                    <div className="font-bold text-white">{selectedApp.lastDetected ? new Date(selectedApp.lastDetected).toLocaleString() : 'Never'}</div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Globe className="w-5 h-5 text-electric-400" />
                    Supported Integration Methods
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedApp.supportedMethods.map(method => {
                      const Icon = METHOD_ICONS[method];
                      return (
                        <span key={method} className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 flex items-center gap-2">
                          <Icon className="w-4 h-4 text-electric-400" />
                          {METHOD_LABELS[method] || method}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Eye className="w-5 h-5 text-cyan-400" />
                    Window Titles
                  </h3>
                  <div className="space-y-2">
                    {selectedApp.windowTitles.map((title, i) => (
                      <div key={i} className="bg-slate-800/50 rounded-lg p-3 flex items-center justify-between">
                        <code className="text-sm text-slate-300 font-mono">{title}</code>
                        <button className="p-1 text-slate-400 hover:text-white" title="Copy">
                          <Copy className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Settings className="w-5 h-5 text-purple-400" />
                    Known Capabilities ({selectedApp.knownCapabilities.length})
                  </h3>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {selectedApp.knownCapabilities.map(cap => (
                      <div key={cap.actionId} className="bg-slate-800/50 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-1">
                          <h4 className="font-medium text-white">{cap.name}</h4>
                          <span className="px-2 py-0.5 text-[10px] font-medium bg-slate-700 text-slate-300 rounded">
                            {METHOD_LABELS[cap.method] || cap.method}
                          </span>
                        </div>
                        <p className="text-sm text-slate-400 mb-2">{cap.description}</p>
                        <div className="flex flex-wrap gap-1">
                          {cap.requiredPermissions.map(perm => (
                            <span key={perm} className="px-2 py-0.5 text-[10px] font-medium bg-slate-700 text-slate-300 rounded">
                              {perm}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-800/50 rounded-lg p-4">
                  <h3 className="text-lg font-semibold text-white mb-4">Metadata</h3>
                  <pre className="text-xs text-slate-400 overflow-x-auto">
                    {JSON.stringify(selectedApp.metadata, null, 2)}
                  </pre>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};