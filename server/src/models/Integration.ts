import mongoose, { Document, Schema } from 'mongoose';

export type IntegrationMethod =
  | 'api'
  | 'oauth'
  | 'webhook'
  | 'database'
  | 'browser_automation'
  | 'desktop_ui_automation'
  | 'accessibility_automation'
  | 'ocr_computer_vision'
  | 'csv_excel'
  | 'human_assisted';

export type IntegrationCapability =
  | 'read'
  | 'write'
  | 'execute'
  | 'batch_read'
  | 'batch_write'
  | 'subscribe'
  | 'verify'
  | 'discover';

export interface ICredentials {
  type: 'api_key' | 'oauth_token' | 'basic_auth' | 'database' | 'windows_credential' | 'none';
  apiKey?: string;
  oauthToken?: string;
  oauthRefreshToken?: string;
  clientId?: string;
  clientSecret?: string;
  username?: string;
  password?: string;
  databaseUri?: string;
  databaseName?: string;
  windowsCredential?: {
    username: string;
    domain?: string;
    encryptedPassword: string;
  };
}

export interface IIntegration extends Document {
  name: string;
  description: string;
  applicationName: string;
  applicationVersion?: string;
  method: IntegrationMethod;
  capabilities: IntegrationCapability[];
  credentials: ICredentials;
  endpoint?: string;
  baseUrl?: string;
  timeoutMs: number;
  retryPolicy: {
    maxRetries: number;
    backoffMs: number;
    retryableErrors: string[];
  };
  rateLimit?: {
    requestsPerWindow: number;
    windowMs: number;
  };
  healthCheckPath?: string;
  metadata: Record<string, unknown>;
  enabled: boolean;
  healthStatus: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  lastHealthCheck?: Date;
  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CredentialsSchema = new Schema<ICredentials>({
  type: { type: String, enum: ['api_key', 'oauth_token', 'basic_auth', 'database', 'windows_credential', 'none'], required: true },
  apiKey: { type: String, select: false },
  oauthToken: { type: String, select: false },
  oauthRefreshToken: { type: String, select: false },
  clientId: { type: String, select: false },
  clientSecret: { type: String, select: false },
  username: { type: String, select: false },
  password: { type: String, select: false },
  databaseUri: { type: String, select: false },
  databaseName: { type: String },
  windowsCredential: {
    username: { type: String },
    domain: { type: String },
    encryptedPassword: { type: String, select: false },
  },
}, { _id: false });

const IntegrationSchema = new Schema<IIntegration>({
  name: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  applicationName: { type: String, required: true, trim: true },
  applicationVersion: { type: String, trim: true },
  method: { type: String, enum: ['api', 'oauth', 'webhook', 'database', 'browser_automation', 'desktop_ui_automation', 'accessibility_automation', 'ocr_computer_vision', 'csv_excel', 'human_assisted'], required: true },
  capabilities: [{ type: String, enum: ['read', 'write', 'execute', 'batch_read', 'batch_write', 'subscribe', 'verify', 'discover'] }],
  credentials: { type: CredentialsSchema, required: true },
  endpoint: { type: String, trim: true },
  baseUrl: { type: String, trim: true },
  timeoutMs: { type: Number, default: 30000 },
  retryPolicy: {
    maxRetries: { type: Number, default: 3 },
    backoffMs: { type: Number, default: 1000 },
    retryableErrors: [{ type: String }],
  },
  rateLimit: {
    requestsPerWindow: { type: Number },
    windowMs: { type: Number },
  },
  healthCheckPath: { type: String, trim: true },
  metadata: { type: Schema.Types.Mixed, default: {} },
  enabled: { type: Boolean, default: true },
  healthStatus: { type: String, enum: ['healthy', 'degraded', 'unhealthy', 'unknown'], default: 'unknown' },
  lastHealthCheck: { type: Date },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, {
  timestamps: true,
  collection: 'integrations',
});

IntegrationSchema.index({ applicationName: 1, method: 1 });
IntegrationSchema.index({ enabled: 1, healthStatus: 1 });
IntegrationSchema.index({ createdBy: 1 });

export const Integration = mongoose.model<IIntegration>('Integration', IntegrationSchema);