import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Search, Filter, Settings, Play, Pause, Stop,
  RefreshCw, Trash2, Edit, Eye, AlertTriangle, CheckCircle,
  XCircle, Wifi, WifiOff, Cpu, Database, Globe, FileSpreadsheet,
  Monitor, MousePointer, Zap, Shield, Clock, Download, Upload,
  ChevronDown, ChevronUp, MoreHorizontal, Copy, ExternalLink
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type IntegrationMethod = 
  | 'api' | 'oauth' | 'webhook' | 'database' 
  | 'browser_automation' | 'desktop_ui_automation' 
  | 'accessibility_automation' | 'ocr_computer_vision' 
  | 'csv_excel' | 'human_assisted';

type IntegrationCapability = 
  | 'read' | 'write' | 'execute' | 'batch_read' 
  | 'batch_write' | 'subscribe' | 'verify' | 'discover';

interface Integration {
  _id: string;
  name: string;
  description: string;
  applicationName: string;
  applicationVersion?: string;
  method: IntegrationMethod;
  capabilities: IntegrationCapability[];
  credentials: { type: string };
  endpoint?: string;
  baseUrl?: string;
  timeoutMs: number;
  enabled: boolean;
  healthStatus: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  lastHealthCheck?: string;
  createdAt: string;
  updatedAt: string;
}

interface IntegrationFormData {
  name: string;
  description: string;
  applicationName: string;
  applicationVersion: string;
  method: IntegrationMethod;
  capabilities: IntegrationCapability[];
  credentials: {
    type: 'api_key' | 'oauth_token' | 'basic_auth' | 'database' | 'windows_credential' | 'none';
    apiKey?: string;
    oauthToken?: string;
    clientId?: string;
    clientSecret?: string;
    username?: string;
    password?: string;
    databaseUri?: string;
    databaseName?: string;
  };
  endpoint: string;
  baseUrl: string;
  timeoutMs: number;
  healthCheckPath: string;
}

const METHOD_ICONS: Record<IntegrationMethod, React.ComponentType<{ className?: string }>> = {
  api: Globe,
  oauth: Shield,
  webhook: Zap,
  database: Database,
  browser_automation: Monitor,
  desktop_ui_automation: MousePointer,
  accessibility_automation: MousePointer,
  ocr_computer_vision: Eye,
  csv_excel: FileSpreadsheet,
  human_assistant: Cpu,
};

const METHOD_LABELS: Record<IntegrationMethod, string> = {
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

const METHOD_COLORS: Record<IntegrationMethod, string> = {
  api: 'bg-electric-500/20 text-electric-400 border-electric-500/40',
  oauth: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/40',
  webhook: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  database: 'bg-green-500/20 text-green-400 border-green-500/40',
  browser_automation: 'bg-purple-500/20 text-purple-400 border-purple-500/40',
  desktop_ui_automation: 'bg-violet-500/20 text-violet-400 border-violet-500/40',
  accessibility_automation: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/40',
  ocr_computer_vision: 'bg-orange-500/20 text-orange-400 border-orange-500/40',
  csv_excel: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
  human_assisted: 'bg-slate-500/20 text-slate-400 border-slate-500/40',
};

const HEALTH_COLORS = {
  healthy: 'bg-emerald-500',
  degraded: 'bg-yellow-500',
  unhealthy: 'bg-rose-500',
  unknown: 'bg-slate-500',
};

const CAPABILITY_LABELS: Record<IntegrationCapability, string> = {
  read: 'Read',
  write: 'Write',
  execute: 'Execute',
  batch_read: 'Batch Read',
  batch_write: 'Batch Write',
  subscribe: 'Subscribe',
  verify: 'Verify',
  discover: 'Discover',
};

export const IntegrationsPage: React.FC = () => {
  const { user, pushNotification } = useAuth();
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingIntegration, setEditingIntegration] = useState<Integration | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [methodFilter, setMethodFilter] = useState<IntegrationMethod | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'healthy' | 'degraded' | 'unhealthy' | 'unknown'>('all');
  const [testingId, setTestingId] = useState<string | null>(null);

  const formData: IntegrationFormData = React.useMemo(() => ({
    name: '',
    description: '',
    applicationName: '',
    applicationVersion: '',
    method: 'api',
    capabilities: ['read'],
    credentials: { type: 'api_key' },
    endpoint: '',
    baseUrl: '',
    timeoutMs: 30000,
    healthCheckPath: '/health',
  }), []);

  const [formState, setFormState] = useState<IntegrationFormData>(formData);

  useEffect(() => {
    fetchIntegrations();
  }, []);

  const fetchIntegrations = async () => {
    try {
      const res = await apiRequest<{ integrations: Integration[] }>('/integrations');
      setIntegrations(res.integrations);
    } catch (error) {
      pushNotification('Failed to load integrations', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingIntegration) {
        await apiRequest(`/integrations/${editingIntegration._id}`, {
          method: 'PATCH',
          body: JSON.stringify(formState),
        });
        pushNotification('Integration updated', 'success');
      } else {
        await apiRequest('/integrations', {
          method: 'POST',
          body: JSON.stringify(formState),
        });
        pushNotification('Integration created', 'success');
      }
      setShowForm(false);
      setEditingIntegration(null);
      setFormState(formData);
      fetchIntegrations();
    } catch (error) {
      pushNotification('Failed to save integration', 'error');
    }
  };

  const handleTest = async (id: string) => {
    setTestingId(id);
    try {
      const res = await apiRequest<{ success: boolean; message: string }>(`/integrations/${id}/test`, {
        method: 'POST',
      });
      pushNotification(res.message, res.success ? 'success' : 'error');
      fetchIntegrations();
    } catch {
      pushNotification('Health check failed', 'error');
    } finally {
      setTestingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this integration?')) return;
    try {
      await apiRequest(`/integrations/${id}`, { method: 'DELETE' });
      pushNotification('Integration deleted', 'success');
      fetchIntegrations();
    } catch {
      pushNotification('Failed to delete integration', 'error');
    }
  };

  const filteredIntegrations = integrations.filter(i => {
    const matchesSearch = i.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      i.applicationName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesMethod = methodFilter === 'all' || i.method === methodFilter;
    const matchesStatus = statusFilter === 'all' || i.healthStatus === statusFilter;
    return matchesSearch && matchesMethod && matchesStatus;
  });

  const methods: IntegrationMethod[] = [
    'api', 'oauth', 'webhook', 'database', 
    'browser_automation', 'desktop_ui_automation', 
    'accessibility_automation', 'ocr_computer_vision', 
    'csv_excel', 'human_assisted'
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Integration Management</h1>
          <p className="text-slate-400 mt-1">Configure and manage connections to external applications</p>
        </div>
        <button
          onClick={() => { setEditingIntegration(null); setFormState(formData); setShowForm(true); }}
          className="px-4 py-2 bg-gradient-to-r from-electric-600 to-cyan-500 text-white rounded-lg font-medium hover:from-electric-500 hover:to-cyan-400 flex items-center gap-2"
        >
          <Plus className="w-4 h-4" /> Add Integration
        </button>
      </div>

      <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
            <input
              type="text"
              placeholder="Search integrations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
            />
          </div>
          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as IntegrationMethod | 'all')}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Methods</option>
            {methods.map(m => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
          >
            <option value="all">All Status</option>
            <option value="healthy">Healthy</option>
            <option value="degraded">Degraded</option>
            <option value="unhealthy">Unhealthy</option>
            <option value="unknown">Unknown</option>
          </select>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {showForm && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => { setShowForm(false); setEditingIntegration(null); setFormState(formData); }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-obsidian-900 border border-slate-800 rounded-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-white">
                  {editingIntegration ? 'Edit Integration' : 'New Integration'}
                </h2>
                <button
                  onClick={() => { setShowForm(false); setEditingIntegration(null); setFormState(formData); }}
                  className="p-2 text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Name *</label>
                    <input
                      type="text"
                      required
                      value={formState.name}
                      onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Application Name *</label>
                    <input
                      type="text"
                      required
                      value={formState.applicationName}
                      onChange={(e) => setFormState({ ...formState, applicationName: e.target.value })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Description</label>
                  <textarea
                    value={formState.description}
                    onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                    rows={3}
                    className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Method *</label>
                    <select
                      value={formState.method}
                      onChange={(e) => setFormState({ ...formState, method: e.target.value as IntegrationMethod })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    >
                      {methods.map(m => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Application Version</label>
                    <input
                      type="text"
                      value={formState.applicationVersion}
                      onChange={(e) => setFormState({ ...formState, applicationVersion: e.target.value })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Capabilities</label>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(CAPABILITY_LABELS).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formState.capabilities.includes(key as IntegrationCapability)}
                          onChange={(e) => setFormState({
                            ...formState,
                            capabilities: e.target.checked
                              ? [...formState.capabilities, key as IntegrationCapability]
                              : formState.capabilities.filter(c => c !== key)
                          })}
                          className="w-4 h-4 accent-electric-500"
                        />
                        <span className="text-sm text-slate-300">{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Credentials Type</label>
                    <select
                      value={formState.credentials.type}
                      onChange={(e) => setFormState({ ...formState, credentials: { ...formState.credentials, type: e.target.value as any } })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    >
                      <option value="api_key">API Key</option>
                      <option value="oauth_token">OAuth Token</option>
                      <option value="basic_auth">Basic Auth</option>
                      <option value="database">Database</option>
                      <option value="none">None</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Timeout (ms)</label>
                    <input
                      type="number"
                      value={formState.timeoutMs}
                      onChange={(e) => setFormState({ ...formState, timeoutMs: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
                {formState.credentials.type === 'api_key' && (
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">API Key</label>
                    <input
                      type="password"
                      value={formState.credentials.apiKey || ''}
                      onChange={(e) => setFormState({ ...formState, credentials: { ...formState.credentials, apiKey: e.target.value } })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                )}
                {formState.credentials.type === 'basic_auth' && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Username</label>
                      <input
                        type="text"
                        value={formState.credentials.username || ''}
                        onChange={(e) => setFormState({ ...formState, credentials: { ...formState.credentials, username: e.target.value } })}
                        className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
                      <input
                        type="password"
                        value={formState.credentials.password || ''}
                        onChange={(e) => setFormState({ ...formState, credentials: { ...formState.credentials, password: e.target.value } })}
                        className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                      />
                    </div>
                  </div>
                )}
                {formState.credentials.type === 'database' && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Database URI</label>
                      <input
                        type="text"
                        value={formState.credentials.databaseUri || ''}
                        onChange={(e) => setFormState({ ...formState, credentials: { ...formState.credentials, databaseUri: e.target.value } })}
                        className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-400 mb-1.5">Database Name</label>
                      <input
                        type="text"
                        value={formState.credentials.databaseName || ''}
                        onChange={(e) => setFormState({ ...formState, credentials: { ...formState.credentials, databaseName: e.target.value } })}
                        className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                      />
                    </div>
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Endpoint / Base URL</label>
                    <input
                      type="text"
                      value={formState.baseUrl}
                      onChange={(e) => setFormState({ ...formState, baseUrl: e.target.value })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Health Check Path</label>
                    <input
                      type="text"
                      value={formState.healthCheckPath}
                      onChange={(e) => setFormState({ ...formState, healthCheckPath: e.target.value })}
                      className="w-full px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-3 pt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => { setShowForm(false); setEditingIntegration(null); setFormState(formData); }}
                    className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-gradient-to-r from-electric-600 to-cyan-500 text-white rounded-lg font-medium hover:from-electric-500 hover:to-cyan-400"
                  >
                    {editingIntegration ? 'Update' : 'Create'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
      ) : filteredIntegrations.length === 0 ? (
        <div className="text-center py-12">
          <Globe className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-white font-medium">No integrations found</h3>
          <p className="text-slate-400 mt-1">Create your first integration to connect external applications</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredIntegrations.map(integration => {
            const Icon = METHOD_ICONS[integration.method];
            return (
              <motion.div
                key={integration._id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-5 hover:border-electric-500/50 transition-colors group"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${METHOD_COLORS[integration.method]}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-white">{integration.name}</h3>
                      <p className="text-xs text-slate-400">{integration.applicationName}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${HEALTH_COLORS[integration.healthStatus]}`} />
                  </div>
                </div>

                <div className="space-y-2 mb-4">
                  <p className="text-sm text-slate-400 line-clamp-2">{integration.description}</p>
                  <div className="flex flex-wrap gap-1">
                    {integration.capabilities.map(cap => (
                      <span key={cap} className="px-2 py-0.5 text-[10px] font-medium bg-slate-800 text-slate-300 rounded">
                        {CAPABILITY_LABELS[cap]}
                      </span>
                    ))}
                  </div>
                  <div className="text-xs text-slate-500">
                    Credentials: {integration.credentials.type.replace('_', ' ')}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleTest(integration._id)}
                      disabled={testingId === integration._id}
                      className="px-3 py-1.5 text-xs bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 disabled:opacity-50 flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3 h-3 ${testingId === integration._id ? 'animate-spin' : ''}`} />
                      Test
                    </button>
                    {integration.baseUrl && (
                      <a
                        href={integration.baseUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 text-xs bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open
                      </a>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => { setFormState(integration as any); setEditingIntegration(integration); setShowForm(true); }}
                      className="p-2 text-slate-400 hover:text-electric-400"
                      title="Edit"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(integration._id)}
                      className="p-2 text-slate-400 hover:text-rose-400"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};