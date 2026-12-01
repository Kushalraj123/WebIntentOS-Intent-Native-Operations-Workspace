import React, { useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  Node,
  Edge,
  MarkerType,
  NodeProps
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Brain,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  GitBranch,
  HelpCircle,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle
} from 'lucide-react';

export interface WorkflowNodeTrace {
  nodeId: string;
  stage: string;
  label: string;
  actionId?: string;
  status:
    | 'PENDING'
    | 'RUNNING'
    | 'COMPLETED'
    | 'FAILED'
    | 'BLOCKED'
    | 'WAITING_FOR_INPUT'
    | 'WAITING_FOR_APPROVAL'
    | 'VERIFIED';
  durationMs?: number;
  error?: string;
}

const STATUS_STYLES: Record<string, { border: string; badge: string; text: string; glow: string }> = {
  PENDING: {
    border: 'border-slate-600/70',
    badge: 'bg-slate-700/80 text-slate-300',
    text: 'text-slate-300',
    glow: ''
  },
  RUNNING: {
    border: 'border-electric-500',
    badge: 'bg-electric-500/20 text-electric-400',
    text: 'text-electric-400',
    glow: 'shadow-glow'
  },
  COMPLETED: {
    border: 'border-cyan-500/70',
    badge: 'bg-cyan-500/20 text-cyan-300',
    text: 'text-cyan-300',
    glow: ''
  },
  VERIFIED: {
    border: 'border-emerald-500',
    badge: 'bg-emerald-500/20 text-emerald-300',
    text: 'text-emerald-300',
    glow: 'shadow-[0_0_20px_-4px_rgba(16,185,129,0.35)]'
  },
  FAILED: {
    border: 'border-rose-500',
    badge: 'bg-rose-500/20 text-rose-300',
    text: 'text-rose-300',
    glow: 'shadow-[0_0_20px_-4px_rgba(244,63,94,0.35)]'
  },
  BLOCKED: {
    border: 'border-red-500',
    badge: 'bg-red-500/20 text-red-300',
    text: 'text-red-300',
    glow: 'shadow-[0_0_20px_-4px_rgba(239,68,68,0.4)]'
  },
  WAITING_FOR_INPUT: {
    border: 'border-amber-400',
    badge: 'bg-amber-500/20 text-amber-300',
    text: 'text-amber-300',
    glow: 'shadow-[0_0_20px_-4px_rgba(245,158,11,0.35)]'
  },
  WAITING_FOR_APPROVAL: {
    border: 'border-violet-400',
    badge: 'bg-violet-500/20 text-violet-300',
    text: 'text-violet-300',
    glow: ''
  }
};

function StageIcon({ stage, status }: { stage: string; status: string }) {
  if (status === 'RUNNING') return <Loader2 className="w-4 h-4 animate-spin text-electric-400" />;
  if (status === 'BLOCKED') return <ShieldAlert className="w-4 h-4 text-red-400" />;
  if (status === 'FAILED') return <XCircle className="w-4 h-4 text-rose-400" />;
  if (status === 'WAITING_FOR_INPUT' || status === 'WAITING_FOR_APPROVAL') {
    return <HelpCircle className="w-4 h-4 text-amber-400" />;
  }
  switch (stage) {
    case 'INTENT_DETECTION':
      return <Brain className="w-4 h-4 text-electric-400" />;
    case 'ENTITY_EXTRACTION':
      return <Sparkles className="w-4 h-4 text-cyanpulse-400" />;
    case 'ACTION_SELECTION':
    case 'WORKFLOW_OPTIMIZATION':
      return <GitBranch className="w-4 h-4 text-cyanpulse-400" />;
    case 'PERMISSION_VALIDATION':
      return <ShieldCheck className="w-4 h-4 text-emerald-400" />;
    case 'EXECUTION':
      return <Cpu className="w-4 h-4 text-electric-400" />;
    case 'STATE_VERIFICATION':
      return <Database className="w-4 h-4 text-emerald-400" />;
    case 'COMPLETION':
      return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
    default:
      return <Clock className="w-4 h-4 text-slate-400" />;
  }
}

const StageNode: React.FC<NodeProps> = ({ data }) => {
  const trace = data as unknown as WorkflowNodeTrace;
  const style = STATUS_STYLES[trace.status] || STATUS_STYLES.PENDING;

  return (
    <div
      className={`min-w-[205px] max-w-[235px] rounded-xl border ${style.border} ${style.glow} bg-white/95 dark:bg-obsidian-900/95 backdrop-blur px-3.5 py-2.5 text-left transition-all`}
    >
      <Handle type="target" position={Position.Left} className="!bg-electric-500 !w-2 !h-2" />
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <StageIcon stage={trace.stage} status={trace.status} />
          {trace.stage.replace(/_/g, ' ')}
        </span>
      </div>
      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug truncate">{trace.label}</div>
      {trace.actionId && (
        <div className="mt-1 font-mono text-[10px] text-electric-600 dark:text-cyanpulse-400 truncate">{trace.actionId}</div>
      )}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide ${style.badge}`}>{trace.status}</span>
        {typeof trace.durationMs === 'number' && (
          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{trace.durationMs}ms</span>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="!bg-cyanpulse-400 !w-2 !h-2" />
    </div>
  );
};

const nodeTypes = { stageNode: StageNode };

export const WorkflowGraph: React.FC<{ nodesTrace: WorkflowNodeTrace[]; heightClass?: string }> = ({
  nodesTrace,
  heightClass = 'h-[310px]'
}) => {
  const { nodes, edges } = useMemo(() => {
    const trace =
      nodesTrace && nodesTrace.length > 0
        ? nodesTrace
        : ([
            { nodeId: 'idle-1', stage: 'INTENT_DETECTION', label: 'Awaiting Intent', status: 'PENDING' },
            { nodeId: 'idle-2', stage: 'ENTITY_EXTRACTION', label: 'Entity Extraction', status: 'PENDING' },
            { nodeId: 'idle-3', stage: 'WORKFLOW_OPTIMIZATION', label: 'Shortest-Path Planner', status: 'PENDING' },
            { nodeId: 'idle-4', stage: 'PERMISSION_VALIDATION', label: 'RBAC Gate', status: 'PENDING' },
            { nodeId: 'idle-5', stage: 'EXECUTION', label: 'Action Execution', status: 'PENDING' },
            { nodeId: 'idle-6', stage: 'STATE_VERIFICATION', label: 'State Verification', status: 'PENDING' },
            { nodeId: 'idle-7', stage: 'COMPLETION', label: 'Verified Outcome', status: 'PENDING' }
          ] as WorkflowNodeTrace[]);

    const rfNodes: Node[] = trace.map((t, idx) => ({
      id: t.nodeId,
      type: 'stageNode',
      position: { x: (idx % 4) * 260 + 20, y: Math.floor(idx / 4) * 145 + 25 },
      data: t as unknown as Record<string, unknown>
    }));

    const rfEdges: Edge[] = trace.slice(0, -1).map((t, idx) => {
      const next = trace[idx + 1];
      const active = next.status === 'RUNNING' || next.status === 'COMPLETED' || next.status === 'VERIFIED';
      const blocked = next.status === 'BLOCKED' || next.status === 'FAILED';
      return {
        id: `e-${t.nodeId}-${next.nodeId}`,
        source: t.nodeId,
        target: next.nodeId,
        animated: next.status === 'RUNNING' || next.status === 'WAITING_FOR_INPUT' || next.status === 'WAITING_FOR_APPROVAL',
        style: {
          stroke: blocked ? '#ef4444' : active ? '#22d3ee' : '#475569',
          strokeWidth: 2
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: blocked ? '#ef4444' : active ? '#22d3ee' : '#475569'
        }
      };
    });

    return { nodes: rfNodes, edges: rfEdges };
  }, [nodesTrace]);

  return (
    <div className={`w-full ${heightClass} rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-obsidian-950/90 overflow-hidden`}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView proOptions={{ hideAttribution: true }}>
        <Background gap={18} size={1} color="#334155" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
};
