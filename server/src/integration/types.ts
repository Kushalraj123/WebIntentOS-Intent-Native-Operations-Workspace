export enum MetricType {
  EXECUTION_TIME = 'execution_time',
  SUCCESS_RATE = 'success_rate',
  FAILURE_RATE = 'failure_rate',
  RECOVERY_RATE = 'recovery_rate',
  UI_INTERACTIONS = 'ui_interactions',
  OCR_USAGE = 'ocr_usage',
  API_RESPONSE_TIME = 'api_response_time',
  VERIFICATION_RATE = 'verification_rate',
  THROUGHPUT = 'throughput',
}

export interface MetricDataPoint {
  timestamp: Date;
  value: number;
  labels: Record<string, string>;
}

export interface AggregatedMetrics {
  metricType: MetricType;
  count: number;
  sum: number;
  min: number;
  max: number;
  avg: number;
  median: number;
  p95: number;
  p99: number;
  labels: Record<string, string>;
}

export type IntegrationMethod =
  | 'api'
  | 'oauth'
  | 'database'
  | 'webhook'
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

export interface IntegrationConfig {
  id: string;
  name: string;
  applicationName: string;
  applicationVersion?: string;
  method: IntegrationMethod;
  enabled: boolean;
  credentials: IntegrationCredentials;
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
  capabilities: IntegrationCapability[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IntegrationCredentials {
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

export interface ConnectorAdapter {
  connect(config: IntegrationConfig): Promise<ConnectionResult>;
  disconnect(): Promise<void>;
  testConnection(): Promise<ConnectionResult>;
  discoverCapabilities(): Promise<DiscoveredCapability[]>;
  execute(request: ExecutionRequest): Promise<ExecutionResult>;
  verify(result: ExecutionResult, context: ExecutionContext): Promise<VerificationResult>;
  getHealthStatus(): Promise<IntegrationHealth>;
  shutdown(): Promise<void>;
}

export interface ExecutionRequest {
  integrationId: string;
  actionId: string;
  inputData: Record<string, unknown>;
  context: ExecutionContext;
}

export interface ExecutionResult {
  success: boolean;
  resourceId?: string;
  resourceType?: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  outputData?: Record<string, unknown>;
  error?: ExecutionError;
  durationMs: number;
  verified: boolean;
}

export interface ExecutionError {
  code: string;
  message: string;
  retryable: boolean;
  recoverable: boolean;
}

export interface ExecutionContext {
  userId: string;
  sessionId: string;
  sharedState: Map<string, unknown>;
  metadata: Record<string, unknown>;
}

export interface VerificationResult {
  verified: boolean;
  confidence: number;
  evidence: string;
  beforeState?: Record<string, unknown>;
  afterState?: Record<string, unknown>;
  checks: VerificationCheck[];
}

export interface VerificationCheck {
  name: string;
  passed: boolean;
  expected?: unknown;
  actual?: unknown;
  message?: string;
}

export interface ConnectionResult {
  success: boolean;
  latencyMs?: number;
  error?: string;
  details?: Record<string, unknown>;
}

export interface DiscoveredCapability {
  actionId: string;
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
}

export interface IntegrationHealth {
  status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  lastCheck: Date;
  latencyMs?: number;
  errorRate?: number;
  successRate?: number;
  details?: Record<string, unknown>;
}

export interface IntegrationCandidate {
  integrationId: string;
  config: IntegrationConfig;
  score: IntegrationScore;
  reasoning: string[];
}

export interface IntegrationScore {
  availability: number;
  executionSpeed: number;
  reliability: number;
  permissionFit: number;
  dataFreshness: number;
  security: number;
  cost: number;
  verificationCapability: number;
  total: number;
}

export interface IntegrationRouterDecision {
  selectedIntegration: IntegrationConfig | null;
  candidates: IntegrationCandidate[];
  reasoning: string[];
  fallbackIntegrations: IntegrationConfig[];
}

export enum ErrorCategory {
  APPLICATION_NOT_RESPONDING = 'application_not_responding',
  UNEXPECTED_SCREEN = 'unexpected_screen',
  LOGIN_EXPIRED = 'login_expired',
  NETWORK_FAILURE = 'network_failure',
  INVALID_CREDENTIALS = 'invalid_credentials',
  MISSING_PRODUCT = 'missing_product',
  AMBIGUOUS_PRODUCT = 'ambiguous_product',
  OCR_CONFIDENCE_LOW = 'ocr_confidence_low',
  UI_ELEMENT_NOT_FOUND = 'ui_element_not_found',
  PERMISSION_DENIED = 'permission_denied',
  DUPLICATE_ACTION = 'duplicate_action',
  VERIFICATION_FAILURE = 'verification_failure',
  TIMEOUT = 'timeout',
  RATE_LIMITED = 'rate_limited',
  UNKNOWN = 'unknown',
}

export enum RecoveryStrategy {
  RETRY = 'retry',
  SWITCH_METHOD = 'switch_method',
  USER_CLARIFICATION = 'user_clarification',
  STOP = 'stop',
  MANUAL_FALLBACK = 'manual_fallback',
  REVALIDATE_STATE = 'revalidate_state',
}

export interface ErrorClassification {
  category: ErrorCategory;
  severity: string;
  retryable: boolean;
  recoverable: boolean;
  suggestedStrategy: RecoveryStrategy;
  suggestedMethod?: IntegrationMethod;
  requiresUserInput: boolean;
  userMessage: string;
}

export interface RecoveryAttempt {
  attemptId: string;
  errorCategory: ErrorCategory;
  strategy: RecoveryStrategy;
  timestamp: Date;
  success: boolean;
  details: string;
}

export interface RecoveryAction {
  type: 'retry' | 'switch_method' | 'user_clarification' | 'stop' | 'manual_fallback';
  reason: string;
  parameters?: Record<string, unknown>;
  targetMethod?: IntegrationMethod;
  requiresUserInput: boolean;
}

export interface ApplicationProfile {
  id: string;
  name: string;
  executablePath: string;
  windowTitlePatterns: string[];
  processNames: string[];
  capabilities: IntegrationCapability[];
  accessibilitySupported: boolean;
  ocrSupported: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type Permission =
  | 'integrations:read'
  | 'integrations:write'
  | 'agents:read'
  | 'agents:write'
  | 'workflows:read'
  | 'workflows:write'
  | 'executions:read'
  | 'executions:write'
  | 'audit:read'
  | 'settings:read'
  | 'settings:write'
  | 'users:read'
  | 'users:write'
  | 'analytics:read'
  | 'products:read'
  | 'products:write'
  | 'orders:read'
  | 'orders:write'
  | 'payments:read'
  | 'payments:write'
  | 'customers:read'
  | 'customers:write'
  | 'reports:read'
  | 'reports:write'
  | 'inventory:write';