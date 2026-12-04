import { ConnectorAdapter, IntegrationConfig, ExecutionRequest, ExecutionResult, VerificationResult, ConnectionResult, DiscoveredCapability, IntegrationHealth, IntegrationMethod, IntegrationCapability, VerificationCheck, ExecutionError, ExecutionContext } from './types.js';
import { z } from 'zod';

export abstract class BaseConnectorAdapter implements ConnectorAdapter {
  abstract readonly method: IntegrationMethod;
  abstract readonly supportedCapabilities: IntegrationCapability[];

  protected config: IntegrationConfig | null = null;
  protected connected = false;

  async connect(config: IntegrationConfig): Promise<ConnectionResult> {
    this.config = config;
    const result = await this.doConnect(config);
    if (result.success) {
      this.connected = true;
    }
    return result;
  }

  async disconnect(): Promise<void> {
    if (this.connected) {
      await this.doDisconnect();
      this.connected = false;
    }
  }

  async testConnection(): Promise<ConnectionResult> {
    if (!this.config) {
      return { success: false, error: 'Not configured' };
    }
    return this.doTestConnection();
  }

  async discoverCapabilities(): Promise<DiscoveredCapability[]> {
    if (!this.connected) {
      throw new Error('Not connected');
    }
    return this.doDiscoverCapabilities();
  }

  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    if (!this.connected || !this.config) {
      throw new Error('Not connected');
    }
    const startTime = Date.now();

    try {
      const result = await this.doExecute(request);
      const durationMs = Date.now() - startTime;

      return {
        ...result,
        durationMs,
      };
    } catch (error) {
      const durationMs = Date.now() - startTime;

      return {
        success: false,
        error: {
          code: 'EXECUTION_ERROR',
          message: error instanceof Error ? error.message : String(error),
          retryable: this.isRetryableError(error),
          recoverable: this.isRecoverableError(error),
        },
        durationMs,
        verified: false,
      };
    }
  }

  async verify(result: ExecutionResult, context: ExecutionContext): Promise<VerificationResult> {
    if (!this.connected) {
      throw new Error('Not connected');
    }
    return this.doVerify(result, context);
  }

  async getHealthStatus(): Promise<IntegrationHealth> {
    if (!this.config) {
      return {
        status: 'unhealthy',
        lastCheck: new Date(),
        errorRate: 1,
        details: { error: 'Not configured' },
      };
    }

    const startTime = Date.now();
    const testResult = await this.testConnection();
    const latencyMs = Date.now() - startTime;

    return {
      status: testResult.success ? 'healthy' : 'unhealthy',
      lastCheck: new Date(),
      latencyMs,
      errorRate: testResult.success ? 0 : 1,
      successRate: testResult.success ? 1 : 0,
      details: testResult.details || {},
    };
  }

  async shutdown(): Promise<void> {
    await this.disconnect();
  }

  protected abstract doConnect(config: IntegrationConfig): Promise<ConnectionResult>;
  protected abstract doDisconnect(): Promise<void>;
  protected abstract doTestConnection(): Promise<ConnectionResult>;
  protected abstract doDiscoverCapabilities(): Promise<DiscoveredCapability[]>;
  protected abstract doExecute(request: ExecutionRequest): Promise<ExecutionResult>;
  protected abstract doVerify(result: ExecutionResult, context: ExecutionContext): Promise<VerificationResult>;

  protected isRetryableError(error: unknown): boolean {
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      return message.includes('timeout') ||
        message.includes('network') ||
        message.includes('econnrefused') ||
        message.includes('etimedout') ||
        message.includes('rate limit') ||
        message.includes('429') ||
        message.includes('503') ||
        message.includes('502') ||
        message.includes('504');
    }
    return false;
  }

  protected isRecoverableError(error: unknown): boolean {
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      return !(
        message.includes('unauthorized') ||
        message.includes('forbidden') ||
        message.includes('401') ||
        message.includes('403') ||
        message.includes('not found') ||
        message.includes('404') ||
        message.includes('invalid') ||
        message.includes('permission denied')
      );
    }
    return false;
  }
}

export function createAdapterForMethod(method: IntegrationMethod): BaseConnectorAdapter | null {
  switch (method) {
    case 'api':
      return new ApiConnectorAdapter();
    case 'csv_excel':
      return new CsvExcelConnectorAdapter();
    case 'database':
      return new DatabaseConnectorAdapter();
    default:
      return null;
  }
}

class ApiConnectorAdapter extends BaseConnectorAdapter {
  readonly method: IntegrationMethod = 'api';
  readonly supportedCapabilities: IntegrationCapability[] = ['read', 'write', 'execute', 'batch_read', 'verify', 'discover'];

  private baseUrl = '';
  private headers: Record<string, string> = {};

  protected async doConnect(config: IntegrationConfig): Promise<ConnectionResult> {
    this.baseUrl = config.baseUrl || config.endpoint || '';
    this.headers = { 'Content-Type': 'application/json' };

    if (config.credentials.type === 'api_key' && config.credentials.apiKey) {
      this.headers['Authorization'] = `Bearer ${config.credentials.apiKey}`;
    } else if (config.credentials.type === 'basic_auth' && config.credentials.username && config.credentials.password) {
      this.headers['Authorization'] = `Basic ${Buffer.from(`${config.credentials.username}:${config.credentials.password}`).toString('base64')}`;
    }

    return { success: true, latencyMs: 0, details: { message: 'API connector configured' } };
  }

  protected async doDisconnect(): Promise<void> {
    this.baseUrl = '';
    this.headers = {};
  }

  protected async doTestConnection(): Promise<ConnectionResult> {
    if (!this.config) return { success: false, error: 'Not configured' };

    try {
      const healthPath = this.config.healthCheckPath || '/health';
      const response = await fetch(`${this.baseUrl}${healthPath}`, {
        method: 'GET',
        headers: this.headers,
        signal: AbortSignal.timeout(this.config.timeoutMs || 5000),
      });

      if (response.ok) {
        return { success: true, latencyMs: 0, details: { message: 'API health check passed' } };
      }
      return { success: false, error: `Health check failed: ${response.status}` };
    } catch (error) {
      return { success: false, error: `Connection test failed: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  protected async doDiscoverCapabilities(): Promise<DiscoveredCapability[]> {
    return [
      {
        actionId: 'api.get',
        name: 'API GET Request',
        description: 'Execute a GET request to the API',
        inputSchema: { path: 'string', query: 'object' },
        outputSchema: { data: 'unknown' },
      },
      {
        actionId: 'api.post',
        name: 'API POST Request',
        description: 'Execute a POST request to the API',
        inputSchema: { path: 'string', body: 'object' },
        outputSchema: { data: 'unknown' },
      },
    ];
  }

  protected async doExecute(request: ExecutionRequest): Promise<ExecutionResult> {
    const { actionId, inputData } = request;
    const config = this.config!;

    let path = '';
    let method = 'GET';
    let body: Record<string, unknown> | undefined;

    if (actionId === 'api.get') {
      path = inputData.path as string;
      method = 'GET';
    } else if (actionId === 'api.post') {
      path = inputData.path as string;
      body = inputData.body as Record<string, unknown>;
      method = 'POST';
    } else {
      throw new Error(`Unknown action: ${actionId}`);
    }

    const url = `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      method,
      headers: this.headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(config.timeoutMs || 30000),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return {
        success: false,
        error: {
          code: `HTTP_${response.status}`,
          message: (data as Record<string, unknown>).message as string || `API request failed with status ${response.status}`,
          retryable: response.status >= 500 || response.status === 429,
          recoverable: response.status < 500 && response.status !== 401 && response.status !== 403,
        },
        durationMs: 0,
        verified: false,
      };
    }

    return {
      success: true,
      outputData: data as Record<string, unknown>,
      durationMs: 0,
      verified: false,
    };
  }

  protected async doVerify(result: ExecutionResult, _context: ExecutionContext): Promise<VerificationResult> {
    return {
      verified: result.success,
      confidence: result.success ? 0.95 : 0,
      evidence: result.success ? 'API response received and parsed successfully' : 'API request failed',
      checks: [
        { name: 'response_received', passed: result.success, message: result.success ? 'Valid response' : 'No response' },
        { name: 'status_ok', passed: result.success, message: result.success ? 'HTTP 2xx' : 'HTTP error' },
      ],
    };
  }
}

class CsvExcelConnectorAdapter extends BaseConnectorAdapter {
  readonly method: IntegrationMethod = 'csv_excel';
  readonly supportedCapabilities: IntegrationCapability[] = ['read', 'write', 'batch_read', 'batch_write', 'verify'];

  private filePath = '';
  private format: 'csv' | 'xlsx' = 'csv';

  protected async doConnect(config: IntegrationConfig): Promise<ConnectionResult> {
    this.filePath = config.metadata.filePath as string || '';
    this.format = (config.metadata.format as 'csv' | 'xlsx') || 'csv';

    if (!this.filePath) {
      return { success: false, error: 'File path not configured' };
    }

    return { success: true, latencyMs: 0, details: { message: 'CSV/Excel connector configured' } };
  }

  protected async doDisconnect(): Promise<void> {
    this.filePath = '';
  }

  protected async doTestConnection(): Promise<ConnectionResult> {
    if (!this.filePath) return { success: false, error: 'File path not configured' };

    try {
      const fs = await import('fs');
      const exists = fs.existsSync(this.filePath);
      return exists
        ? { success: true, latencyMs: 0, details: { message: 'File accessible' } }
        : { success: false, error: 'File not found' };
    } catch (error) {
      return { success: false, error: `File access failed: ${error instanceof Error ? error.message : String(error)}` };
    }
  }

  protected async doDiscoverCapabilities(): Promise<DiscoveredCapability[]> {
    return [
      {
        actionId: 'csv.read',
        name: 'Read CSV/Excel File',
        description: 'Read data from CSV or Excel file',
        inputSchema: { sheetName: 'string', limit: 'number' },
        outputSchema: { records: 'array' },
      },
      {
        actionId: 'csv.write',
        name: 'Write CSV/Excel File',
        description: 'Write data to CSV or Excel file',
        inputSchema: { data: 'array', sheetName: 'string' },
        outputSchema: { written: 'number' },
      },
    ];
  }

  protected async doExecute(request: ExecutionRequest): Promise<ExecutionResult> {
    const { actionId, inputData } = request;
    const XLSX = await import('xlsx');
    const fs = await import('fs');

    if (actionId === 'csv.read') {
      const workbook = XLSX.readFile(this.filePath);
      const sheetName = inputData.sheetName as string || workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

      const limit = inputData.limit as number | undefined;
      const limitedData = limit ? data.slice(0, limit) : data;

      return {
        success: true,
        outputData: { records: limitedData },
        durationMs: 0,
        verified: false,
      };
    }

    if (actionId === 'csv.write') {
      const data = inputData.data as Array<Record<string, unknown>>;
      const sheetName = inputData.sheetName as string || 'Sheet1';

      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.json_to_sheet(data);
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
      XLSX.writeFile(workbook, this.filePath);

      return {
        success: true,
        outputData: { written: data.length, filePath: this.filePath },
        durationMs: 0,
        verified: false,
      };
    }

    throw new Error(`Unknown action: ${actionId}`);
  }

  protected async doVerify(result: ExecutionResult, _context: ExecutionContext): Promise<VerificationResult> {
    return {
      verified: result.success,
      confidence: result.success ? 0.9 : 0,
      evidence: result.success ? 'File operation completed' : 'File operation failed',
      checks: [
        { name: 'file_operation', passed: result.success, message: result.success ? 'Success' : 'Failed' },
      ],
    };
  }
}

class DatabaseConnectorAdapter extends BaseConnectorAdapter {
  readonly method: IntegrationMethod = 'database';
  readonly supportedCapabilities: IntegrationCapability[] = ['read', 'write', 'execute', 'batch_read', 'batch_write', 'verify', 'discover'];

  private connectionString = '';
  private dbName = '';

  protected async doConnect(config: IntegrationConfig): Promise<ConnectionResult> {
    this.connectionString = config.credentials.databaseUri as string || '';
    this.dbName = config.credentials.databaseName as string || '';

    if (!this.connectionString) {
      return { success: false, error: 'Database URI not configured' };
    }

    return { success: true, latencyMs: 0, details: { message: 'Database connector configured' } };
  }

  protected async doDisconnect(): Promise<void> {
    this.connectionString = '';
    this.dbName = '';
  }

  protected async doTestConnection(): Promise<ConnectionResult> {
    return { success: true, latencyMs: 0, details: { message: 'Database connector ready (lazy connection)' } };
  }

  protected async doDiscoverCapabilities(): Promise<DiscoveredCapability[]> {
    return [
      {
        actionId: 'db.query',
        name: 'Execute Database Query',
        description: 'Execute a read query on the database',
        inputSchema: { collection: 'string', filter: 'object', projection: 'object', limit: 'number' },
        outputSchema: { results: 'array' },
      },
      {
        actionId: 'db.insert',
        name: 'Insert Database Record',
        description: 'Insert a new record into the database',
        inputSchema: { collection: 'string', document: 'object' },
        outputSchema: { id: 'string' },
      },
      {
        actionId: 'db.update',
        name: 'Update Database Record',
        description: 'Update an existing record in the database',
        inputSchema: { collection: 'string', filter: 'object', update: 'object' },
        outputSchema: { modified: 'number' },
      },
    ];
  }

  protected async doExecute(_request: ExecutionRequest): Promise<ExecutionResult> {
    return {
      success: false,
      error: {
        code: 'NOT_IMPLEMENTED',
        message: 'Database connector execution not yet implemented - requires MongoDB driver integration',
        retryable: false,
        recoverable: false,
      },
      durationMs: 0,
      verified: false,
    };
  }

  protected async doVerify(result: ExecutionResult, _context: ExecutionContext): Promise<VerificationResult> {
    return {
      verified: result.success,
      confidence: result.success ? 0.9 : 0,
      evidence: result.success ? 'Database operation completed' : 'Database operation failed',
      checks: [
        { name: 'db_operation', passed: result.success, message: result.success ? 'Success' : 'Failed' },
      ],
    };
  }
}