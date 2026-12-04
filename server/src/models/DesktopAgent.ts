import mongoose, { Document, Schema } from 'mongoose';

export interface IApplicationProfile extends Document {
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
  lastDetected?: Date;
  isActive: boolean;
  metadata: Record<string, unknown>;
  detectedByAgentId: string;
}

const ApplicationProfileSchema = new Schema<IApplicationProfile>({
  name: { type: String, required: true, trim: true },
  displayName: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  version: { type: String, trim: true },
  installedPath: { type: String, trim: true },
  executableName: { type: String, trim: true },
  windowTitles: [{ type: String, trim: true }],
  supportedMethods: [{ type: String, trim: true }],
  knownCapabilities: [{
    actionId: { type: String, required: true },
    name: { type: String, required: true },
    description: { type: String },
    inputSchema: { type: Schema.Types.Mixed },
    outputDescription: { type: String },
    requiredPermissions: [{ type: String }],
    method: { type: String, required: true },
  }],
  lastDetected: { type: Date },
  isActive: { type: Boolean, default: true },
  metadata: { type: Schema.Types.Mixed, default: {} },
  detectedByAgentId: { type: String, required: true },
}, {
  timestamps: true,
  collection: 'application_profiles',
});

ApplicationProfileSchema.index({ name: 1, detectedByAgentId: 1 }, { unique: true });
ApplicationProfileSchema.index({ category: 1 });
ApplicationProfileSchema.index({ isActive: 1 });

export const ApplicationProfile = mongoose.model<IApplicationProfile>('ApplicationProfile', ApplicationProfileSchema);

export interface IDesktopAgent extends Document {
  agentId: string;
  deviceId: string;
  deviceName: string;
  os: string;
  osVersion: string;
  agentVersion: string;
  status: 'online' | 'offline' | 'busy' | 'error';
  lastHeartbeat: Date;
  connectedIntegrations: string[];
  detectedApplications: mongoose.Types.ObjectId[];
  currentTask?: {
    workflowId: string;
    actionId: string;
    startedAt: Date;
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
  registeredAt: Date;
  lastSeenAt: Date;
}

const DesktopAgentSchema = new Schema<IDesktopAgent>({
  agentId: { type: String, required: true, unique: true },
  deviceId: { type: String, required: true },
  deviceName: { type: String, required: true, trim: true },
  os: { type: String, required: true },
  osVersion: { type: String },
  agentVersion: { type: String, required: true },
  status: { type: String, enum: ['online', 'offline', 'busy', 'error'], default: 'offline' },
  lastHeartbeat: { type: Date, default: Date.now },
  connectedIntegrations: [{ type: String }],
  detectedApplications: [{ type: Schema.Types.ObjectId, ref: 'ApplicationProfile' }],
  currentTask: {
    workflowId: { type: String },
    actionId: { type: String },
    startedAt: { type: Date },
    progress: { type: Number, default: 0 },
  },
  capabilities: {
    uiAutomation: { type: Boolean, default: true },
    accessibility: { type: Boolean, default: true },
    ocr: { type: Boolean, default: false },
    computerVision: { type: Boolean, default: false },
    screenshot: { type: Boolean, default: true },
  },
  resourceUsage: {
    cpuPercent: { type: Number, default: 0 },
    memoryMb: { type: Number, default: 0 },
    diskMb: { type: Number, default: 0 },
  },
  registeredAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
}, {
  timestamps: true,
  collection: 'desktop_agents',
});

DesktopAgentSchema.index({ deviceId: 1 });
DesktopAgentSchema.index({ status: 1 });
DesktopAgentSchema.index({ lastHeartbeat: 1 });

export const DesktopAgent = mongoose.model<IDesktopAgent>('DesktopAgent', DesktopAgentSchema);

export interface IAutomationTask extends Document {
  taskId: string;
  workflowId: string;
  actionId: string;
  integrationId: string;
  input: Record<string, unknown>;
  targetApplication: mongoose.Types.ObjectId;
  priority: 'low' | 'normal' | 'high' | 'critical';
  timeoutMs: number;
  retryPolicy: {
    maxRetries: number;
    backoffMs: number;
  };
  verificationRequired: boolean;
  assignedAgentId?: string;
  status: 'queued' | 'assigned' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
  result?: {
    success: boolean;
    data?: Record<string, unknown>;
    error?: { code: string; message: string; retryable: boolean; recoverable: boolean };
    beforeState?: Record<string, unknown> | null;
    afterState?: Record<string, unknown> | null;
    verification?: {
      verified: boolean;
      confidence: number;
      evidence: string;
      checks: Array<{ name: string; passed: boolean; expected?: unknown; actual?: unknown; message: string }>;
    };
    metrics: {
      startTime: Date;
      endTime: Date;
      durationMs: number;
      method: string;
      interactions: number;
      ocrUsage: boolean;
      apiCalls: number;
      bytesTransferred: number;
      cacheHits: number;
      cacheMisses: number;
    };
    trace: Array<{ timestamp: Date; stage: string; message: string; data?: Record<string, unknown>; durationMs?: number }>;
  };
  error?: string;
  createdAt: Date;
  assignedAt?: Date;
  startedAt?: Date;
  completedAt?: Date;
}

const AutomationTaskSchema = new Schema<IAutomationTask>({
  taskId: { type: String, required: true, unique: true },
  workflowId: { type: String, required: true },
  actionId: { type: String, required: true },
  integrationId: { type: String, required: true },
  input: { type: Schema.Types.Mixed, required: true },
  targetApplication: { type: Schema.Types.ObjectId, ref: 'ApplicationProfile', required: true },
  priority: { type: String, enum: ['low', 'normal', 'high', 'critical'], default: 'normal' },
  timeoutMs: { type: Number, default: 60000 },
  retryPolicy: {
    maxRetries: { type: Number, default: 2 },
    backoffMs: { type: Number, default: 2000 },
  },
  verificationRequired: { type: Boolean, default: true },
  assignedAgentId: { type: String },
  status: { type: String, enum: ['queued', 'assigned', 'running', 'paused', 'completed', 'failed', 'cancelled'], default: 'queued' },
  result: { type: Schema.Types.Mixed },
  error: { type: String },
  createdAt: { type: Date, default: Date.now },
  assignedAt: { type: Date },
  startedAt: { type: Date },
  completedAt: { type: Date },
}, {
  timestamps: true,
  collection: 'automation_tasks',
});

AutomationTaskSchema.index({ workflowId: 1 });
AutomationTaskSchema.index({ status: 1 });
AutomationTaskSchema.index({ assignedAgentId: 1 });
AutomationTaskSchema.index({ createdAt: -1 });

export const AutomationTask = mongoose.model<IAutomationTask>('AutomationTask', AutomationTaskSchema);