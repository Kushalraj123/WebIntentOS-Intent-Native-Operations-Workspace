import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Settings, User, Shield, Bell, Palette, Database,
  Globe, Key, Cpu, HardDrive, MemoryStick, Wifi,
  Save, RefreshCw, CheckCircle, AlertTriangle,
  Eye, EyeOff, ToggleLeft, ToggleRight, Trash2,
  Download, Upload, Plus, Edit, Copy, ExternalLink
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface AppSettings {
  _id: string;
  key: string;
  costWeights: {
    actionCount: number;
    executionTime: number;
    risk: number;
    resourceUsage: number;
  };
  requireApprovalForHighRisk: boolean;
  aiProviderMode: 'auto' | 'demo-deterministic' | 'llm-structured';
  rateLimitPerMinute: number;
  updatedBy: string;
  updatedAt: string;
}

interface UserProfile {
  userId: string;
  name: string;
  email: string;
  role: string;
  department: string;
  isActive: boolean;
  lastLoginAt: string;
  createdAt: string;
}

export const SettingsPage: React.FC = () => {
  const { user, pushNotification } = useAuth();
  const [activeTab, setActiveTab] = useState<'general' | 'ai' | 'security' | 'integrations' | 'cost' | 'profile'>('general');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [generalSettings, setGeneralSettings] = useState({
    rateLimitPerMinute: 120,
    timezone: 'UTC',
    dateFormat: 'ISO',
    language: 'en',
  });

  const [aiSettings, setAiSettings] = useState({
    aiProviderMode: 'auto' as 'auto' | 'demo-deterministic' | 'llm-structured',
    geminiModel: 'gemini-2.0-flash',
    openaiModel: 'gpt-4o-mini',
    temperature: 0.1,
    maxTokens: 2048,
  });

  const [securitySettings, setSecuritySettings] = useState({
    requireApprovalForHighRisk: true,
    sessionTimeoutMinutes: 60,
    maxLoginAttempts: 5,
    lockoutDurationMinutes: 15,
    passwordMinLength: 8,
    requireMfa: false,
    auditLogRetentionDays: 90,
  });

  const [costWeights, setCostWeights] = useState({
    actionCount: 100,
    executionTime: 0.05,
    risk: 5,
    resourceUsage: 2,
  });

  useEffect(() => {
    fetchSettings();
    fetchProfile();
  }, []);

  const fetchSettings = async () => {
    try {
      const res = await apiRequest<{ settings: AppSettings }>('/governance/settings');
      setSettings(res.settings);
      setCostWeights(res.settings.costWeights);
      setGeneralSettings({ ...generalSettings, rateLimitPerMinute: res.settings.rateLimitPerMinute });
      setAiSettings({ ...aiSettings, aiProviderMode: res.settings.aiProviderMode });
      setSecuritySettings({ ...securitySettings, requireApprovalForHighRisk: res.settings.requireApprovalForHighRisk });
    } catch (error) {
      pushNotification('Failed to load settings', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchProfile = async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/auth/me');
      setProfile(res.user);
    } catch (error) {
      pushNotification('Failed to load profile', 'error');
    }
  };

  const handleSaveSettings = async (section: string) => {
    setSaving(true);
    try {
      let body: any = {};
      if (section === 'general') body.rateLimitPerMinute = generalSettings.rateLimitPerMinute;
      if (section === 'ai') body.aiProviderMode = aiSettings.aiProviderMode;
      if (section === 'security') body.requireApprovalForHighRisk = securitySettings.requireApprovalForHighRisk;
      if (section === 'cost') body.costWeights = costWeights;

      await apiRequest('/governance/settings', {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      pushNotification(`${section} settings saved`, 'success');
      fetchSettings();
    } catch (error) {
      pushNotification('Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const tabs = [
    { id: 'general', label: 'General', icon: Settings },
    { id: 'ai', label: 'AI & LLM', icon: Cpu },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'cost', label: 'Cost Weights', icon: Database },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <p className="text-slate-400 mt-1">Configure WebIntentOS platform settings</p>
        </div>
      </div>

      <div className="flex gap-1 bg-obsidian-900/90 border border-slate-800 rounded-lg p-1 mb-6">
        {tabs.map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'bg-electric-500/20 text-electric-400'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="animate-pulse space-y-6">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-6">
              <div className="h-4 bg-slate-800 rounded w-1/4 mb-4" />
              <div className="h-3 bg-slate-800 rounded w-full mb-2" />
              <div className="h-3 bg-slate-800 rounded w-3/4" />
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl overflow-hidden">
          {activeTab === 'general' && (
            <div className="p-6 space-y-6">
              <h2 className="text-xl font-bold text-white">General Settings</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Rate Limit (requests/minute)</label>
                  <input
                    type="number"
                    value={generalSettings.rateLimitPerMinute}
                    onChange={(e) => setGeneralSettings({ ...generalSettings, rateLimitPerMinute: Number(e.target.value) })}
                    min={10}
                    max={1000}
                    className="w-full max-w-xs px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Timezone</label>
                  <select
                    value={generalSettings.timezone}
                    onChange={(e) => setGeneralSettings({ ...generalSettings, timezone: e.target.value })}
                    className="w-full max-w-xs px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                  >
                    <option value="UTC">UTC</option>
                    <option value="America/New_York">Eastern Time</option>
                    <option value="America/Chicago">Central Time</option>
                    <option value="America/Denver">Mountain Time</option>
                    <option value="America/Los_Angeles">Pacific Time</option>
                    <option value="Europe/London">London</option>
                    <option value="Europe/Paris">Paris</option>
                    <option value="Asia/Tokyo">Tokyo</option>
                    <option value="Asia/Kolkata">Kolkata</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Date Format</label>
                  <select
                    value={generalSettings.dateFormat}
                    onChange={(e) => setGeneralSettings({ ...generalSettings, dateFormat: e.target.value })}
                    className="w-full max-w-xs px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                  >
                    <option value="ISO">ISO 8601 (YYYY-MM-DD)</option>
                    <option value="US">US (MM/DD/YYYY)</option>
                    <option value="EU">EU (DD/MM/YYYY)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">Language</label>
                  <select
                    value={generalSettings.language}
                    onChange={(e) => setGeneralSettings({ ...generalSettings, language: e.target.value })}
                    className="w-full max-w-xs px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                  >
                    <option value="en">English</option>
                    <option value="hi">Hindi</option>
                    <option value="es">Spanish</option>
                    <option value="fr">French</option>
                    <option value="de">German</option>
                  </select>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => handleSaveSettings('general')}
                  disabled={saving}
                  className="px-6 py-2 bg-gradient-to-r from-electric-600 to-cyan-500 text-white rounded-lg font-medium hover:from-electric-500 hover:to-cyan-400 disabled:opacity-50 flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save General Settings'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'ai' && (
            <div className="p-6 space-y-6">
              <h2 className="text-xl font-bold text-white">AI & LLM Configuration</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">AI Provider Mode</label>
                  <select
                    value={aiSettings.aiProviderMode}
                    onChange={(e) => setAiSettings({ ...aiSettings, aiProviderMode: e.target.value as any })}
                    className="w-full max-w-xs px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                  >
                    <option value="auto">Auto (Prefer LLM if keys configured)</option>
                    <option value="llm-structured">Force LLM Structured Output</option>
                    <option value="demo-deterministic">Deterministic Demo Mode</option>
                  </select>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Gemini Model</label>
                    <input
                      type="text"
                      value={aiSettings.geminiModel}
                      onChange={(e) => setAiSettings({ ...aiSettings, geminiModel: e.target.value })}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">OpenAI Model</label>
                    <input
                      type="text"
                      value={aiSettings.openaiModel}
                      onChange={(e) => setAiSettings({ ...aiSettings, openaiModel: e.target.value })}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Temperature</label>
                    <input
                      type="number"
                      value={aiSettings.temperature}
                      onChange={(e) => setAiSettings({ ...aiSettings, temperature: Number(e.target.value) })}
                      min={0}
                      max={2}
                      step={0.1}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Max Tokens</label>
                    <input
                      type="number"
                      value={aiSettings.maxTokens}
                      onChange={(e) => setAiSettings({ ...aiSettings, maxTokens: Number(e.target.value) })}
                      min={512}
                      max={8192}
                      step={512}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
                <div className="bg-slate-800/50 rounded-lg p-4">
                  <h3 className="font-medium text-white mb-2">API Keys (Configure in Environment)</h3>
                  <div className="grid sm:grid-cols-2 gap-4 text-sm">
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-full ${import.meta.env.VITE_GEMINI_API_KEY ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      <span>Gemini API Key: {import.meta.env.VITE_GEMINI_API_KEY ? 'Configured' : 'Not Set'}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`w-3 h-3 rounded-full ${import.meta.env.VITE_OPENAI_API_KEY ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                      <span>OpenAI API Key: {import.meta.env.VITE_OPENAI_API_KEY ? 'Configured' : 'Not Set'}</span>
                    </div>
                  </div>
                  <p className="text-slate-400 text-sm mt-2">Set VITE_GEMINI_API_KEY and VITE_OPENAI_API_KEY in your environment variables to enable LLM features.</p>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => handleSaveSettings('ai')}
                  disabled={saving}
                  className="px-6 py-2 bg-gradient-to-r from-electric-600 to-cyan-500 text-white rounded-lg font-medium hover:from-electric-500 hover:to-cyan-400 disabled:opacity-50 flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save AI Settings'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <div className="p-6 space-y-6">
              <h2 className="text-xl font-bold text-white">Security Settings</h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-white">Require Approval for High-Risk Mutations</p>
                    <p className="text-sm text-slate-400">Require human approval before executing price changes, inventory updates, order cancellations, etc.</p>
                  </div>
                  <button
                    onClick={() => setSecuritySettings({ ...securitySettings, requireApprovalForHighRisk: !securitySettings.requireApprovalForHighRisk })}
                    className={`relative w-14 h-8 rounded-full transition-colors ${securitySettings.requireApprovalForHighRisk ? 'bg-electric-500' : 'bg-slate-600'}`}
                  >
                    <span className={`absolute top-1 transition-transform ${securitySettings.requireApprovalForHighRisk ? 'translate-x-6' : 'translate-x-1'} w-6 h-6 bg-white rounded-full`} />
                  </button>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Session Timeout (minutes)</label>
                    <input
                      type="number"
                      value={securitySettings.sessionTimeoutMinutes}
                      onChange={(e) => setSecuritySettings({ ...securitySettings, sessionTimeoutMinutes: Number(e.target.value) })}
                      min={5}
                      max={1440}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Max Login Attempts</label>
                    <input
                      type="number"
                      value={securitySettings.maxLoginAttempts}
                      onChange={(e) => setSecuritySettings({ ...securitySettings, maxLoginAttempts: Number(e.target.value) })}
                      min={1}
                      max={20}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Lockout Duration (minutes)</label>
                    <input
                      type="number"
                      value={securitySettings.lockoutDurationMinutes}
                      onChange={(e) => setSecuritySettings({ ...securitySettings, lockoutDurationMinutes: Number(e.target.value) })}
                      min={1}
                      max={1440}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Password Min Length</label>
                    <input
                      type="number"
                      value={securitySettings.passwordMinLength}
                      onChange={(e) => setSecuritySettings({ ...securitySettings, passwordMinLength: Number(e.target.value) })}
                      min={6}
                      max={128}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-white">Require MFA</p>
                      <p className="text-sm text-slate-400">Enforce multi-factor authentication for all users</p>
                    </div>
                    <button
                      onClick={() => setSecuritySettings({ ...securitySettings, requireMfa: !securitySettings.requireMfa })}
                      className={`relative w-14 h-8 rounded-full transition-colors ${securitySettings.requireMfa ? 'bg-electric-500' : 'bg-slate-600'}`}
                    >
                      <span className={`absolute top-1 transition-transform ${securitySettings.requireMfa ? 'translate-x-6' : 'translate-x-1'} w-6 h-6 bg-white rounded-full`} />
                    </button>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">Audit Log Retention (days)</label>
                    <input
                      type="number"
                      value={securitySettings.auditLogRetentionDays}
                      onChange={(e) => setSecuritySettings({ ...securitySettings, auditLogRetentionDays: Number(e.target.value) })}
                      min={1}
                      max={365}
                      className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
                    />
                  </div>
                </div>
              </div>
              <div className="pt-4 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => handleSaveSettings('security')}
                  disabled={saving}
                  className="px-6 py-2 bg-gradient-to-r from-electric-600 to-cyan-500 text-white rounded-lg font-medium hover:from-electric-500 hover:to-cyan-400 disabled:opacity-50 flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Security Settings'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'cost' && (
            <div className="p-6 space-y-6">
              <h2 className="text-xl font-bold text-white">Workflow Cost Weights</h2>
              <p className="text-slate-400">Adjust the weights used by the planner to select the shortest valid workflow. Higher values = more important.</p>
              <div className="space-y-4">
                {[
                  { key: 'actionCount', label: 'Action Count Weight', description: 'Penalty per action in the workflow', default: 100 },
                  { key: 'executionTime', label: 'Execution Time Weight', description: 'Penalty per millisecond of estimated execution time', default: 0.05 },
                  { key: 'risk', label: 'Risk Weight', description: 'Penalty per risk level (LOW=1, MEDIUM=2, HIGH=3, CRITICAL=4)', default: 5 },
                  { key: 'resourceUsage', label: 'Resource Usage Weight', description: 'Penalty for resource-intensive operations', default: 2 },
                ].map(item => (
                  <div key={item.key} className="bg-slate-800/50 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <p className="font-medium text-white">{item.label}</p>
                        <p className="text-sm text-slate-400">{item.description}</p>
                      </div>
                      <input
                        type="number"
                        value={costWeights[item.key as keyof typeof costWeights]}
                        onChange={(e) => setCostWeights({ ...costWeights, [item.key]: Number(e.target.value) })}
                        step={item.key === 'executionTime' ? 0.01 : 1}
                        min={0}
                        className="w-24 px-3 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500 text-right"
                      />
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-electric-500 transition-all duration-300"
                        style={{ width: `${Math.min(100, (costWeights[item.key as keyof typeof costWeights] / (item.default * 2)) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="pt-4 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => handleSaveSettings('cost')}
                  disabled={saving}
                  className="px-6 py-2 bg-gradient-to-r from-electric-600 to-cyan-500 text-white rounded-lg font-medium hover:from-electric-500 hover:to-cyan-400 disabled:opacity-50 flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Cost Weights'}
                </button>
              </div>
            </div>
          )}

          {activeTab === 'profile' && profile && (
            <div className="p-6 space-y-6">
              <h2 className="text-xl font-bold text-white">User Profile</h2>
              <div className="grid sm:grid-cols-2 gap-6">
                <div className="bg-slate-800/50 rounded-xl p-6">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-full bg-electric-500/20 flex items-center justify-center">
                      <span className="text-2xl font-bold text-electric-400">
                        {profile.name.charAt(0)}
                      </span>
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-white">{profile.name}</h3>
                      <p className="text-slate-400">{profile.email}</p>
                    </div>
                  </div>
                  <div className="mt-6 space-y-3">
                    <div className="flex justify-between">
                      <span className="text-slate-400">User ID</span>
                      <span className="font-mono text-white">{profile.userId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Role</span>
                      <span className="px-2 py-0.5 text-sm font-medium bg-electric-500/20 text-electric-400 rounded">{profile.role}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Department</span>
                      <span className="text-white">{profile.department}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Status</span>
                      <span className={`px-2 py-0.5 text-sm font-medium rounded ${profile.isActive ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                        {profile.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Last Login</span>
                      <span className="text-white">{new Date(profile.lastLoginAt).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Member Since</span>
                      <span className="text-white">{new Date(profile.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-4">
                  <div className="bg-slate-800/50 rounded-xl p-6">
                    <h3 className="font-semibold text-white mb-4">Change Password</h3>
                    <div className="space-y-3">
                      <div>
                        <label className="block text-sm font-medium text-slate-300 mb-1">Current Password</label>
                        <input type="password" className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300 mb-1">New Password</label>
                        <input type="password" className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-300 mb-1">Confirm New Password</label>
                        <input type="password" className="w-full px-4 py-2 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500" />
                      </div>
                      <button className="w-full px-4 py-2 bg-electric-600 text-white rounded-lg hover:bg-electric-500">Update Password</button>
                    </div>
                  </div>
                  <div className="bg-slate-800/50 rounded-xl p-6">
                    <h3 className="font-semibold text-white mb-4">Preferences</h3>
                    <div className="space-y-3">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-white">Email Notifications</span>
                        <button className="relative w-12 h-6 bg-electric-500 rounded-full" />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-white">Push Notifications</span>
                        <button className="relative w-12 h-6 bg-electric-500 rounded-full" />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-white">Dark Mode</span>
                        <button className="relative w-12 h-6 bg-electric-500 rounded-full" />
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};