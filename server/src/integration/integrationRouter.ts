import { v4 as uuidv4 } from 'uuid';
import {
  IntegrationConfig,
  IntegrationMethod,
  IntegrationCapability,
  IntegrationCandidate,
  IntegrationScore,
  IntegrationRouterDecision,
  ExecutionRequest,
  ExecutionResult,
  VerificationResult,
  ConnectorAdapter,
  RecoveryAction,
  ApplicationProfile,
  ExecutionContext,
} from './types.js';
import { BaseConnectorAdapter, createAdapterForMethod } from './adapters.js';
import { AuthActor } from '../security/authMiddleware.js';
import { hasPermissions, Permission } from '../security/rbac.js';
import { UserRole } from '../models/User.js';

const METHOD_PRIORITY: Record<IntegrationMethod, number> = {
  api: 10,
  oauth: 9,
  database: 8,
  webhook: 7,
  browser_automation: 6,
  desktop_ui_automation: 5,
  accessibility_automation: 4,
  ocr_computer_vision: 3,
  csv_excel: 2,
  human_assisted: 1,
};

const CAPABILITY_METHOD_MAP: Record<IntegrationCapability, IntegrationMethod[]> = {
  read: ['api', 'oauth', 'database', 'webhook', 'browser_automation', 'desktop_ui_automation', 'accessibility_automation', 'ocr_computer_vision', 'csv_excel'],
  write: ['api', 'oauth', 'database', 'browser_automation', 'desktop_ui_automation', 'accessibility_automation', 'csv_excel'],
  execute: ['api', 'oauth', 'webhook', 'browser_automation', 'desktop_ui_automation', 'accessibility_automation'],
  batch_read: ['api', 'database', 'csv_excel'],
  batch_write: ['api', 'database', 'csv_excel'],
  subscribe: ['webhook', 'api'],
  verify: ['api', 'database', 'browser_automation', 'desktop_ui_automation', 'accessibility_automation', 'ocr_computer_vision'],
  discover: ['api', 'database', 'browser_automation', 'desktop_ui_automation', 'accessibility_automation'],
};

interface ScoringWeights {
  availability: number;
  executionSpeed: number;
  reliability: number;
  permissionFit: number;
  dataFreshness: number;
  security: number;
  cost: number;
  verificationCapability: number;
}

const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  availability: 0.20,
  executionSpeed: 0.15,
  reliability: 0.20,
  permissionFit: 0.15,
  dataFreshness: 0.10,
  security: 0.10,
  cost: 0.05,
  verificationCapability: 0.05,
};

const METHOD_CHARACTERISTICS: Record<IntegrationMethod, {
  baseSpeed: number;
  baseReliability: number;
  baseSecurity: number;
  baseCost: number;
  verificationSupport: number;
  requiresLocalAgent: boolean;
}> = {
  api: { baseSpeed: 95, baseReliability: 90, baseSecurity: 85, baseCost: 90, verificationSupport: 90, requiresLocalAgent: false },
  oauth: { baseSpeed: 85, baseReliability: 88, baseSecurity: 95, baseCost: 80, verificationSupport: 85, requiresLocalAgent: false },
  database: { baseSpeed: 90, baseReliability: 95, baseSecurity: 75, baseCost: 85, verificationSupport: 95, requiresLocalAgent: false },
  webhook: { baseSpeed: 100, baseReliability: 70, baseSecurity: 80, baseCost: 95, verificationSupport: 60, requiresLocalAgent: false },
  browser_automation: { baseSpeed: 40, baseReliability: 60, baseSecurity: 70, baseCost: 50, verificationSupport: 75, requiresLocalAgent: true },
  desktop_ui_automation: { baseSpeed: 30, baseReliability: 55, baseSecurity: 65, baseCost: 40, verificationSupport: 70, requiresLocalAgent: true },
  accessibility_automation: { baseSpeed: 35, baseReliability: 65, baseSecurity: 70, baseCost: 45, verificationSupport: 80, requiresLocalAgent: true },
  ocr_computer_vision: { baseSpeed: 25, baseReliability: 50, baseSecurity: 60, baseCost: 30, verificationSupport: 65, requiresLocalAgent: true },
  csv_excel: { baseSpeed: 60, baseReliability: 80, baseSecurity: 70, baseCost: 85, verificationSupport: 50, requiresLocalAgent: false },
  human_assisted: { baseSpeed: 10, baseReliability: 95, baseSecurity: 100, baseCost: 20, verificationSupport: 100, requiresLocalAgent: false },
};

export class IntegrationRouter {
  private integrations: Map<string, IntegrationConfig> = new Map();
  private adapters: Map<string, ConnectorAdapter> = new Map();
  private healthCache: Map<string, { health: any; timestamp: number }> = new Map();
  private scoringWeights: ScoringWeights = DEFAULT_SCORING_WEIGHTS;
  private executionHistory: Map<string, Array<{ success: boolean; durationMs: number; timestamp: Date }>> = new Map();

  registerIntegration(config: IntegrationConfig): void {
    this.integrations.set(config.id, config);
    this.createAdapter(config);
  }

  unregisterIntegration(integrationId: string): void {
    this.integrations.delete(integrationId);
    const adapter = this.adapters.get(integrationId);
    if (adapter) {
      adapter.disconnect();
      this.adapters.delete(integrationId);
    }
    this.healthCache.delete(integrationId);
    this.executionHistory.delete(integrationId);
  }

  getIntegration(integrationId: string): IntegrationConfig | undefined {
    return this.integrations.get(integrationId);
  }

  listIntegrations(): IntegrationConfig[] {
    return Array.from(this.integrations.values());
  }

  async selectBestIntegration(params: {
    requiredCapabilities: IntegrationCapability[];
    actor: AuthActor;
    context?: ExecutionContext;
    preferredMethods?: IntegrationMethod[];
    excludeMethods?: IntegrationMethod[];
    requiredApplication?: string;
  }): Promise<IntegrationRouterDecision> {
    const { requiredCapabilities, actor, context, preferredMethods, excludeMethods = [], requiredApplication } = params;

    const candidates = await this.scoreIntegrations({
      requiredCapabilities,
      actor,
      context,
      preferredMethods,
      excludeMethods,
      requiredApplication,
    });

    const permittedCandidates = candidates.filter(c => c.score.permissionFit > 0);
    const sortedCandidates = [...candidates].sort((a, b) => b.score.total - a.score.total);

    const selected = permittedCandidates.length > 0
      ? permittedCandidates[0]
      : sortedCandidates[0] || null;

    const fallbacks = sortedCandidates
      .filter(c => c !== selected)
      .slice(0, 3)
      .map(c => c.config);

    const reasoning = selected
      ? this.generateReasoning(selected, requiredCapabilities, actor.role)
      : ['No suitable integration found for the required capabilities'];

    return {
      selectedIntegration: selected?.config || null,
      candidates: sortedCandidates,
      reasoning,
      fallbackIntegrations: fallbacks,
    };
  }

  private async scoreIntegrations(params: {
    requiredCapabilities: IntegrationCapability[];
    actor: AuthActor;
    context?: ExecutionContext;
    preferredMethods?: IntegrationMethod[];
    excludeMethods: IntegrationMethod[];
    requiredApplication?: string;
  }): Promise<IntegrationCandidate[]> {
    const { requiredCapabilities, actor, context, preferredMethods, excludeMethods, requiredApplication } = params;

    const candidates: IntegrationCandidate[] = [];

    for (const config of this.integrations.values()) {
      if (!config.enabled) continue;
      if (excludeMethods.includes(config.method)) continue;
      if (requiredApplication && config.applicationName !== requiredApplication) continue;

      const capabilityMatch = requiredCapabilities.every(cap => config.capabilities.includes(cap));
      if (!capabilityMatch) continue;

      const permissionFit = this.calculatePermissionFit(config, actor.role);
      if (permissionFit === 0) continue;

      const health = await this.getHealthStatus(config.id);
      const availability = health.status === 'healthy' ? 1 : health.status === 'degraded' ? 0.6 : 0.2;

      const history = this.executionHistory.get(config.id) || [];
      const recentHistory = history.slice(-100);
      const successRate = recentHistory.length > 0
        ? recentHistory.filter(h => h.success).length / recentHistory.length
        : METHOD_CHARACTERISTICS[config.method].baseReliability / 100;

      const avgDuration = recentHistory.length > 0
        ? recentHistory.reduce((sum, h) => sum + h.durationMs, 0) / recentHistory.length
        : this.estimateDuration(config.method);

      const characteristics = METHOD_CHARACTERISTICS[config.method];
      const methodPriority = preferredMethods?.includes(config.method) ? 1.2 : 1.0;

      const score: IntegrationScore = {
        availability,
        executionSpeed: this.normalizeSpeed(avgDuration, characteristics.baseSpeed),
        reliability: successRate,
        permissionFit,
        dataFreshness: this.calculateDataFreshness(config.method),
        security: characteristics.baseSecurity / 100,
        cost: characteristics.baseCost / 100,
        verificationCapability: characteristics.verificationSupport / 100,
        total: 0,
      };

      score.total = (
        score.availability * this.scoringWeights.availability +
        score.executionSpeed * this.scoringWeights.executionSpeed +
        score.reliability * this.scoringWeights.reliability +
        score.permissionFit * this.scoringWeights.permissionFit +
        score.dataFreshness * this.scoringWeights.dataFreshness +
        score.security * this.scoringWeights.security +
        score.cost * this.scoringWeights.cost +
        score.verificationCapability * this.scoringWeights.verificationCapability
      ) * methodPriority * (METHOD_PRIORITY[config.method] / 10);

      const reasoning = this.generateReasoning({ integrationId: config.id, config, score, reasoning: [] }, requiredCapabilities, actor.role);

      candidates.push({ integrationId: config.id, config, score, reasoning });
    }

    return candidates;
  }

  private calculatePermissionFit(config: IntegrationConfig, role: UserRole): number {
    const requiredPermissions = this.getRequiredPermissionsForCapabilities(config.capabilities);
    if (requiredPermissions.length === 0) return 1;

    const check = hasPermissions(role, requiredPermissions);
    return check.allowed ? 1 : 0;
  }

  private getRequiredPermissionsForCapabilities(capabilities: IntegrationCapability[]): Permission[] {
    const permMap: Record<IntegrationCapability, Permission[]> = {
      read: ['products:read', 'orders:read', 'payments:read', 'customers:read', 'reports:read'],
      write: ['products:write', 'orders:write', 'payments:write', 'customers:write', 'reports:write', 'inventory:write'],
      execute: ['orders:write', 'payments:write'],
      batch_read: ['products:read', 'orders:read', 'payments:read', 'customers:read'],
      batch_write: ['products:write', 'orders:write', 'inventory:write'],
      subscribe: [],
      verify: ['products:read', 'orders:read', 'payments:read'],
      discover: [],
    };

    const perms = new Set<Permission>();
    for (const cap of capabilities) {
      for (const p of permMap[cap] || []) {
        perms.add(p);
      }
    }
    return Array.from(perms);
  }

  private normalizeSpeed(avgDurationMs: number, baseSpeed: number): number {
    if (avgDurationMs <= 0) return baseSpeed / 100;
    const normalized = Math.max(0, 1 - (avgDurationMs / 30000));
    return normalized * 0.7 + (baseSpeed / 100) * 0.3;
  }

  private calculateDataFreshness(method: IntegrationMethod): number {
    switch (method) {
      case 'api':
      case 'oauth':
      case 'database':
      case 'webhook':
        return 1.0;
      case 'browser_automation':
      case 'desktop_ui_automation':
      case 'accessibility_automation':
        return 0.9;
      case 'ocr_computer_vision':
        return 0.7;
      case 'csv_excel':
        return 0.5;
      case 'human_assisted':
        return 0.3;
      default:
        return 0.5;
    }
  }

  private estimateDuration(method: IntegrationMethod): number {
    switch (method) {
      case 'api':
      case 'oauth':
        return 200;
      case 'database':
        return 150;
      case 'webhook':
        return 50;
      case 'browser_automation':
        return 15000;
      case 'desktop_ui_automation':
        return 20000;
      case 'accessibility_automation':
        return 10000;
      case 'ocr_computer_vision':
        return 25000;
      case 'csv_excel':
        return 500;
      case 'human_assisted':
        return 120000;
      default:
        return 5000;
    }
  }

  private generateReasoning(candidate: IntegrationCandidate, requiredCapabilities: IntegrationCapability[], role: UserRole): string[] {
    const { config, score } = candidate;
    const reasons: string[] = [];

    reasons.push(`Method: ${config.method} (priority: ${METHOD_PRIORITY[config.method]}/10)`);
    reasons.push(`Capability match: ${requiredCapabilities.filter(c => config.capabilities.includes(c)).length}/${requiredCapabilities.length} required capabilities supported`);

    if (score.permissionFit === 1) {
      reasons.push(`RBAC: Role ${role} has all required permissions`);
    } else {
      reasons.push(`RBAC: Role ${role} missing permissions for this integration`);
    }

    reasons.push(`Availability: ${(score.availability * 100).toFixed(0)}% (last health: ${this.healthCache.get(config.id)?.health?.status || 'unknown'})`);
    reasons.push(`Est. speed: ${(score.executionSpeed * 100).toFixed(0)}% (historical avg: ${this.getAvgDuration(config.id)}ms)`);
    reasons.push(`Reliability: ${(score.reliability * 100).toFixed(0)}% (recent success rate)`);
    reasons.push(`Data freshness: ${(score.dataFreshness * 100).toFixed(0)}%`);
    reasons.push(`Security score: ${(score.security * 100).toFixed(0)}%`);
    reasons.push(`Verification support: ${(score.verificationCapability * 100).toFixed(0)}%`);
    reasons.push(`Total weighted score: ${(score.total * 100).toFixed(1)}%`);

    return reasons;
  }

  private getAvgDuration(integrationId: string): number {
    const history = this.executionHistory.get(integrationId) || [];
    if (history.length === 0) return 0;
    return Math.round(history.reduce((sum, h) => sum + h.durationMs, 0) / history.length);
  }

  async getHealthStatus(integrationId: string): Promise<any> {
    const cached = this.healthCache.get(integrationId);
    if (cached && Date.now() - cached.timestamp < 60000) {
      return cached.health;
    }

    const adapter = this.adapters.get(integrationId);
    if (!adapter) {
      return { status: 'unknown', latencyMs: -1, successRate: 0, lastCheck: new Date(), errors: ['No adapter'], details: {} };
    }

    try {
      const health = await adapter.getHealthStatus();
      this.healthCache.set(integrationId, { health, timestamp: Date.now() });
      return health;
    } catch (error) {
      const health = {
        integrationId,
        status: 'unhealthy' as const,
        latencyMs: -1,
        successRate: 0,
        lastCheck: new Date(),
        errors: [error instanceof Error ? error.message : String(error)],
        details: {},
      };
      this.healthCache.set(integrationId, { health, timestamp: Date.now() });
      return health;
    }
  }

  async execute(request: ExecutionRequest): Promise<ExecutionResult> {
    const adapter = this.adapters.get(request.integrationId);
    if (!adapter) {
      throw new Error(`No adapter found for integration ${request.integrationId}`);
    }

    const config = this.integrations.get(request.integrationId);
    if (!config) {
      throw new Error(`Integration ${request.integrationId} not found`);
    }

    const startTime = Date.now();
    let result: ExecutionResult;

    try {
      result = await adapter.execute(request);
    } catch (error) {
      result = {
        success: false,
        error: {
          code: 'ADAPTER_ERROR',
          message: error instanceof Error ? error.message : String(error),
          retryable: false,
          recoverable: false,
        },
        durationMs: Date.now() - startTime,
        verified: false,
      };
    }

    this.recordExecution(config.id, result.success, result.durationMs);

    // Idempotency handled at workflow level

    return result;
  }

  async verify(request: ExecutionRequest, result: ExecutionResult): Promise<VerificationResult> {
    const adapter = this.adapters.get(request.integrationId);
    if (!adapter) {
      throw new Error(`No adapter found for integration ${request.integrationId}`);
    }
    return adapter.verify(result, request.context);
  }

  private recordExecution(integrationId: string, success: boolean, durationMs: number): void {
    const history = this.executionHistory.get(integrationId) || [];
    history.push({ success, durationMs, timestamp: new Date() });
    if (history.length > 1000) history.shift();
    this.executionHistory.set(integrationId, history);
  }

  private createAdapter(config: IntegrationConfig): void {
    const adapter = createAdapterForMethod(config.method);
    if (adapter) {
      this.adapters.set(config.id, adapter);
    }
  }

  async connectAll(): Promise<void> {
    for (const config of this.integrations.values()) {
      if (config.enabled) {
        const adapter = this.adapters.get(config.id);
        if (adapter) {
          try {
            await adapter.connect(config);
          } catch (error) {
            console.error(`Failed to connect integration ${config.id}:`, error);
          }
        }
      }
    }
  }

  async disconnectAll(): Promise<void> {
    for (const adapter of this.adapters.values()) {
      try {
        await adapter.disconnect();
      } catch (error) {
        console.error('Failed to disconnect adapter:', error);
      }
    }
  }

  setScoringWeights(weights: Partial<ScoringWeights>): void {
    this.scoringWeights = { ...this.scoringWeights, ...weights };
  }

  getScoringWeights(): ScoringWeights {
    return { ...this.scoringWeights };
  }
}

export const integrationRouter = new IntegrationRouter();