import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Search, Filter, RefreshCw, Play, Pause, Stop,
  ChevronDown, ChevronUp, MoreHorizontal, Settings,
  Zap, Shield, Globe, Database, FileSpreadsheet, Cpu,
  Eye, Edit, Trash2, Copy, Download, Upload,
  ArrowRight, ArrowLeft, Plus, Minus, CheckCircle,
  XCircle, AlertTriangle, Info, HelpCircle
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';

interface PlannerReport {
  goalCapabilities: string[];
  initialCapabilities: string[];
  availableActionsConsidered: number;
  validCandidatesFound: number;
  selectedWorkflow: CandidateWorkflow | null;
  unoptimizedBaseline: CandidateWorkflow | null;
  alternativeWorkflows: CandidateWorkflow[];
  actionSavings: {
    actionsSaved: number;
    timeSavedMs: number;
    percentFewerActions: number;
  } | null;
  excludedSteps: Array<{ actionId: string; reason: string }>;
  validityProof: string[];
  permissionSummary: {
    allowed: boolean;
    blockedActions: Array<{ actionId: string; missingPermissions: string[] }>;
  };
}

interface CandidateWorkflow {
  id: string;
  label: string;
  steps: PlannedStep[];
  actionCount: number;
  totalEstimatedTimeMs: number;
  totalRiskScore: number;
  totalResourceWeight: number;
  totalCost: number;
  permitted: boolean;
  blockedSteps: Array<{ actionId: string; missingPermissions: string[] }>;
}

interface PlannedStep {
  actionId: string;
  name: string;
  description: string;
  domain: string;
  preconditions: string[];
  produces: string[];
  requiredPermissions: string[];
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  requiresApproval: boolean;
  isMutation: boolean;
  estimatedTimeMs: number;
  resourceWeight: number;
  rationale: string;
}

const RISK_COLORS = {
  LOW: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
  MEDIUM: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40',
  HIGH: 'bg-orange-500/20 text-orange-400 border-orange-500/40',
  CRITICAL: 'bg-rose-500/20 text-rose-400 border-rose-500/40',
};

const DOMAIN_COLORS = {
  products: 'bg-blue-500/20 text-blue-400',
  orders: 'bg-green-500/20 text-green-400',
  payments: 'bg-purple-500/20 text-purple-400',
  customers: 'bg-orange-500/20 text-orange-400',
  reports: 'bg-pink-500/20 text-pink-400',
  context: 'bg-slate-500/20 text-slate-400',
};

export const WorkflowPlannerPage: React.FC = () => {
  const { pushNotification } = useAuth();
  const [report, setReport] = useState<PlannerReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [testQuery, setTestQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState<'ADMIN' | 'MANAGER' | 'ANALYST' | 'STAFF'>('ADMIN');
  const [expandedWorkflow, setExpandedWorkflow] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState<string | null>(null);

  const exampleQueries = [
    'Compare products P-1001, P-1002, P-1003 by price, stock and sales',
    'Update the stock of headphones to 50',
    'Generate last month sales report and export as CSV',
    'Find orders pending for more than 7 days',
    'Investigate why payment PAY-1004 failed',
    'Find customers who spent over 5000 last month and export',
    'Change price of product P-1001 to 1000',
    'Export the previous results',
  ];

  const runPlanner = async () => {
    if (!testQuery.trim()) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ plannerReport: PlannerReport }>('/intent/plan', {
        method: 'POST',
        body: JSON.stringify({ request: testQuery, actorRole: selectedRole }),
      });
      setReport(res.plannerReport);
    } catch (error) {
      pushNotification('Failed to run planner', 'error');
    } finally {
      setLoading(false);
    }
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  if (!report) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Workflow Planner</h1>
            <p className="text-slate-400 mt-1">Test and visualize the Shortest Valid Workflow Planner</p>
          </div>
        </div>

        <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">Test Query</label>
              <textarea
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                rows={3}
                placeholder="Enter a natural language command..."
                className="w-full px-4 py-3 bg-obsidian-950 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {exampleQueries.map((q, i) => (
                <button
                  key={i}
                  onClick={() => setTestQuery(q)}
                  className="px-3 py-1.5 text-sm bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 hover:text-white transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-4">
              <label className="text-sm text-slate-400">Test as Role:</label>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as any)}
                className="px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:outline-none focus:border-electric-500"
              >
                <option value="ADMIN">Admin</option>
                <option value="MANAGER">Manager</option>
                <option value="ANALYST">Analyst</option>
                <option value="STAFF">Staff</option>
              </select>
              <button
                onClick={runPlanner}
                disabled={loading || !testQuery.trim()}
                className="px-6 py-2 bg-gradient-to-r from-electric-600 to-cyan-500 text-white rounded-lg font-medium hover:from-electric-500 hover:to-cyan-400 disabled:opacity-50 flex items-center gap-2"
              >
                <Zap className="w-4 h-4" />
                {loading ? 'Planning...' : 'Run Planner'}
              </button>
            </div>
          </div>
        </div>

        <div className="text-center py-12">
          <Info className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-white font-medium">Enter a query to see the workflow plan</h3>
          <p className="text-slate-400 mt-1">The planner will find the shortest valid workflow for your request</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Workflow Planner</h1>
          <p className="text-slate-400 mt-1">Shortest Valid Workflow Planning Results</p>
        </div>
        <button
          onClick={() => { setReport(null); setTestQuery(''); }}
          className="px-4 py-2 bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700 flex items-center gap-2"
        >
          <ArrowLeft className="w-4 h-4" />
          New Query
        </button>
      </div>

      <div className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span className="text-slate-400">Query:</span>
          <span className="font-mono text-electric-400 bg-slate-800 px-2 py-1 rounded">{testQuery}</span>
          <span className="text-slate-400">Role:</span>
          <span className="px-2 py-1 bg-slate-800 rounded text-white">{selectedRole}</span>
          <span className="text-slate-400">Actions Considered:</span>
          <span className="font-bold text-white">{report.availableActionsConsidered}</span>
          <span className="text-slate-400">Valid Candidates:</span>
          <span className="font-bold text-white">{report.validCandidatesFound}</span>
          <span className={`px-2 py-1 rounded text-sm font-medium ${report.permissionSummary.allowed ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
            {report.permissionSummary.allowed ? 'Permitted' : 'Blocked'}
          </span>
        </div>
      </div>

      {report.actionSavings && (
        <div className="bg-electric-500/10 border border-electric-500/20 rounded-xl p-4 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-electric-400" />
              <div>
                <p className="font-semibold text-white">Optimization Applied</p>
                <p className="text-slate-400 text-sm">
                  Saved {report.actionSavings.actionsSaved} actions ({report.actionSavings.percentFewerActions}% fewer), 
                  {formatDuration(report.actionSavings.timeSavedMs)} faster
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
            <Shield className="w-5 h-5 text-electric-400" />
            Selected Workflow: {report.selectedWorkflow?.label || 'None'}
          </h2>

          {report.selectedWorkflow ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-obsidian-900/90 border border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="p-4 border-b border-slate-800 bg-slate-900/50">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-slate-400">Steps:</span>
                    <span className="font-bold text-white">{report.selectedWorkflow.actionCount}</span>
                    <span className="text-sm text-slate-400">Est. Time:</span>
                    <span className="font-bold text-white">{formatDuration(report.selectedWorkflow.totalEstimatedTimeMs)}</span>
                    <span className="text-sm text-slate-400">Risk Score:</span>
                    <span className="font-bold text-white">{report.selectedWorkflow.totalRiskScore}</span>
                    <span className="text-sm text-slate-400">Cost:</span>
                    <span className="font-bold text-white">{report.selectedWorkflow.totalCost.toFixed(1)}</span>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-sm font-medium ${report.selectedWorkflow.permitted ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                    {report.selectedWorkflow.permitted ? 'Permitted' : 'Blocked'}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-800">
                {report.selectedWorkflow.steps.map((step, index) => (
                  <motion.div
                    key={step.actionId}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="p-4 hover:bg-slate-900/50 transition-colors"
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-electric-500/20 flex items-center justify-center text-electric-400 font-bold text-sm">
                        {index + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="font-semibold text-white">{step.name}</h3>
                          <span className={`px-2 py-0.5 text-xs font-medium rounded ${RISK_COLORS[step.riskLevel]}`}>
                            {step.riskLevel}
                          </span>
                          <span className={`px-2 py-0.5 text-xs font-medium rounded ${DOMAIN_COLORS[step.domain as keyof typeof DOMAIN_COLORS] || 'bg-slate-500/20 text-slate-400'}`}>
                            {step.domain}
                          </span>
                          {step.requiresApproval && (
                            <span className="px-2 py-0.5 text-xs font-medium bg-yellow-500/20 text-yellow-400 rounded">
                              Approval Required
                            </span>
                          )}
                          {step.isMutation && (
                            <span className="px-2 py-0.5 text-xs font-medium bg-rose-500/20 text-rose-400 rounded">
                              Mutation
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-400 mb-2">{step.description}</p>
                        <p className="text-xs text-slate-500 mb-2">{step.rationale}</p>
                        <div className="flex flex-wrap gap-2 text-xs">
                          {step.preconditions.length > 0 && (
                            <span className="px-2 py-0.5 bg-slate-800 rounded text-slate-400">
                              Pre: {step.preconditions.join(', ')}
                            </span>
                          )}
                          {step.produces.length > 0 && (
                            <span className="px-2 py-0.5 bg-electric-500/20 text-electric-400 rounded">
                              Produces: {step.produces.join(', ')}
                            </span>
                          )}
                          {step.requiredPermissions.length > 0 && (
                            <span className="px-2 py-0.5 bg-slate-800 rounded text-slate-400">
                              Perms: {step.requiredPermissions.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="text-center py-12">
              <XCircle className="w-12 h-12 text-rose-500 mx-auto mb-4" />
              <h3 className="text-white font-medium">No valid workflow found</h3>
              <p className="text-slate-400 mt-1">The planner could not find a valid path to achieve the goal</p>
            </div>
          )}
        </div>

        {report.unoptimizedBaseline && report.unoptimizedBaseline.id !== report.selectedWorkflow?.id && (
          <div>
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <Info className="w-5 h-5 text-cyan-400" />
              Unoptimized Baseline (for comparison)
            </h2>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-obsidian-900/90 border border-slate-800 rounded-xl overflow-hidden"
            >
              <div className="p-4 border-b border-slate-800 bg-slate-900/50">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <span className="text-sm text-slate-400">Steps:</span>
                    <span className="font-bold text-white">{report.unoptimizedBaseline.actionCount}</span>
                    <span className="text-sm text-slate-400">Est. Time:</span>
                    <span className="font-bold text-white">{formatDuration(report.unoptimizedBaseline.totalEstimatedTimeMs)}</span>
                    <span className="text-sm text-slate-400">Cost:</span>
                    <span className="font-bold text-white">{report.unoptimizedBaseline.totalCost.toFixed(1)}</span>
                  </div>
                </div>
              </div>
              <div className="divide-y divide-slate-800">
                {report.unoptimizedBaseline.steps.map((step, index) => (
                  <div key={step.actionId} className="p-4 hover:bg-slate-900/50 transition-colors">
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium text-slate-400">{index + 1}.</span>
                      <span className="font-medium text-white">{step.name}</span>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded ${RISK_COLORS[step.riskLevel]}`}>
                        {step.riskLevel}
                      </span>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded ${DOMAIN_COLORS[step.domain as keyof typeof DOMAIN_COLORS] || 'bg-slate-500/20 text-slate-400'}`}>
                        {step.domain}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        )}

        {report.alternativeWorkflows.length > 0 && (
          <div>
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-purple-400" />
              Alternative Workflows
            </h2>
            <div className="space-y-3">
              {report.alternativeWorkflows.map((workflow, i) => (
                <motion.div
                  key={workflow.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="bg-obsidian-900/90 border border-slate-800 rounded-xl p-4 hover:border-electric-500/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <h3 className="font-semibold text-white">{workflow.label}</h3>
                      <span className={`px-2 py-0.5 text-xs font-medium rounded ${workflow.permitted ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                        {workflow.permitted ? 'Permitted' : 'Blocked'}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-slate-400">
                      <span>Steps: <span className="font-bold text-white">{workflow.actionCount}</span></span>
                      <span>Time: <span className="font-bold text-white">{formatDuration(workflow.totalEstimatedTimeMs)}</span></span>
                      <span>Cost: <span className="font-bold text-white">{workflow.totalCost.toFixed(1)}</span></span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {workflow.steps.map(step => (
                      <span key={step.actionId} className="px-2 py-0.5 text-xs bg-slate-800 text-slate-300 rounded">
                        {step.name}
                      </span>
                    ))}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {report.excludedSteps.length > 0 && (
          <div>
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <Minus className="w-5 h-5 text-slate-400" />
              Excluded Steps (Optimization Rationale)
            </h2>
            <div className="space-y-2">
              {report.excludedSteps.map((excluded, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="bg-slate-800/50 border border-slate-700 rounded-lg p-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-0.5 text-xs font-medium bg-slate-700 text-slate-300 rounded">
                      {excluded.actionId}
                    </span>
                    <p className="text-sm text-slate-400">{excluded.reason}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {report.validityProof.length > 0 && (
          <div>
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <CheckCircle className="w-5 h-5 text-emerald-400" />
              Validity Proof
            </h2>
            <div className="bg-slate-900/50 border border-slate-700 rounded-lg p-4 font-mono text-sm">
              {report.validityProof.map((line, i) => (
                <div key={i} className="text-slate-300 mb-1">{line}</div>
              ))}
            </div>
          </div>
        )}

        {report.permissionSummary.blockedActions.length > 0 && (
          <div>
            <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-rose-400" />
              Permission Blocks
            </h2>
            <div className="space-y-2">
              {report.permissionSummary.blockedActions.map((blocked, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="bg-rose-500/10 border border-rose-500/20 rounded-lg p-3"
                >
                  <div className="font-medium text-rose-400">{blocked.actionId}</div>
                  <div className="text-sm text-slate-400 mt-1">
                    Missing: {blocked.missingPermissions.join(', ')}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};