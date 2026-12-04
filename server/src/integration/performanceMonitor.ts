import { MetricType, MetricDataPoint, AggregatedMetrics } from './types.js';

interface PerformanceMonitorConfig {
  retentionHours: number;
}

export class PerformanceMonitor {
  private retentionHours: number;
  private metrics: Map<MetricType, MetricDataPoint[]> = new Map();
  private counters: Map<string, number> = new Map();
  private histograms: Map<string, number[]> = new Map();
  private gauges: Map<string, number> = new Map();

  constructor(config: PerformanceMonitorConfig = { retentionHours: 24 }) {
    this.retentionHours = config.retentionHours;
    Object.values(MetricType).forEach(type => {
      this.metrics.set(type, []);
    });
  }

  recordExecution(params: {
    integrationId: string;
    method: string;
    actionId: string;
    durationMs: number;
    success: boolean;
    verified: boolean;
    interactions?: number;
    ocrUsed?: boolean;
    apiCalls?: number;
    bytesTransferred?: number;
    cacheHits?: number;
    cacheMisses?: number;
  }): void {
    const timestamp = new Date();
    const labels = {
      integration_id: params.integrationId,
      method: params.method,
      action_id: params.actionId,
    };

    this.addMetric(MetricType.EXECUTION_TIME, timestamp, params.durationMs, labels);
    this.addMetric(MetricType.SUCCESS_RATE, timestamp, params.success ? 1.0 : 0.0, labels);
    this.addMetric(MetricType.VERIFICATION_RATE, timestamp, params.verified ? 1.0 : 0.0, labels);

    if (params.interactions && params.interactions > 0) {
      this.addMetric(MetricType.UI_INTERACTIONS, timestamp, params.interactions, labels);
    }

    if (params.ocrUsed) {
      this.addMetric(MetricType.OCR_USAGE, timestamp, 1.0, labels);
    }

    if (params.apiCalls && params.apiCalls > 0) {
      this.addMetric(MetricType.API_RESPONSE_TIME, timestamp, params.durationMs / params.apiCalls, labels);
    }

    this.incrementCounter(`executions_total:${params.integrationId}:${params.actionId}`);
    if (params.success) {
      this.incrementCounter(`executions_success:${params.integrationId}:${params.actionId}`);
    } else {
      this.incrementCounter(`executions_failed:${params.integrationId}:${params.actionId}`);
    }

    if (params.verified) {
      this.incrementCounter(`verifications_passed:${params.integrationId}:${params.actionId}`);
    } else {
      this.incrementCounter(`verifications_failed:${params.integrationId}:${params.actionId}`);
    }
  }

  recordRecovery(integrationId: string, success: boolean): void {
    const labels = { integration_id: integrationId };
    this.addMetric(MetricType.RECOVERY_RATE, new Date(), success ? 1.0 : 0.0, labels);
    if (success) {
      this.incrementCounter(`recoveries_success:${integrationId}`);
    } else {
      this.incrementCounter(`recoveries_failed:${integrationId}`);
    }
  }

  recordApiLatency(integrationId: string, endpoint: string, durationMs: number): void {
    const labels = { integration_id: integrationId, endpoint };
    this.addMetric(MetricType.API_RESPONSE_TIME, new Date(), durationMs, labels);
  }

  incrementCounter(name: string, value: number = 1): void {
    const current = this.counters.get(name) || 0;
    this.counters.set(name, current + value);
  }

  setGauge(name: string, value: number): void {
    this.gauges.set(name, value);
  }

  observeHistogram(name: string, value: number): void {
    const values = this.histograms.get(name) || [];
    values.push(value);
    if (values.length > 10000) {
      values.splice(0, values.length - 5000);
    }
    this.histograms.set(name, values);
  }

  private addMetric(type: MetricType, timestamp: Date, value: number, labels: Record<string, string>): void {
    const points = this.metrics.get(type) || [];
    points.push({ timestamp, value, labels });
    if (points.length > 10000) {
      points.splice(0, points.length - 5000);
    }
    this.metrics.set(type, points);
  }

  getAggregatedMetrics(
    metricType: MetricType,
    since?: Date,
    labelsFilter?: Record<string, string>
  ): AggregatedMetrics | null {
    const cutoff = since || new Date(Date.now() - this.retentionHours * 60 * 60 * 1000);
    const points = (this.metrics.get(metricType) || [])
      .filter(p => p.timestamp >= cutoff && 
        (!labelsFilter || Object.entries(labelsFilter).every(([k, v]) => p.labels[k] === v)))
    ;

    if (points.length === 0) return null;

    const values = points.map(p => p.value).sort((a, b) => a - b);
    const count = values.length;

    return {
      metricType,
      count,
      sum: values.reduce((a, b) => a + b, 0),
      min: values[0],
      max: values[count - 1],
      avg: values.reduce((a, b) => a + b, 0) / count,
      median: values[Math.floor(count / 2)],
      p95: values[Math.floor(count * 0.95)],
      p99: values[Math.floor(count * 0.99)],
      labels: labelsFilter || {},
    };
  }

  getIntegrationSummary(integrationId: string, hours: number = 1): Record<string, unknown> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    const execTime = this.getAggregatedMetrics(MetricType.EXECUTION_TIME, since, { integration_id: integrationId });
    const successRate = this.getAggregatedMetrics(MetricType.SUCCESS_RATE, since, { integration_id: integrationId });
    const verificationRate = this.getAggregatedMetrics(MetricType.VERIFICATION_RATE, since, { integration_id: integrationId });
    const uiInteractions = this.getAggregatedMetrics(MetricType.UI_INTERACTIONS, since, { integration_id: integrationId });
    const ocrUsage = this.getAggregatedMetrics(MetricType.OCR_USAGE, since, { integration_id: integrationId });
    const recoveryRate = this.getAggregatedMetrics(MetricType.RECOVERY_RATE, since, { integration_id: integrationId });

    const totalExecutions = this.counters.get(`executions_total:${integrationId}:*`) || 0;
    const successful = this.counters.get(`executions_success:${integrationId}:*`) || 0;
    const failed = this.counters.get(`executions_failed:${integrationId}:*`) || 0;
    const verified = this.counters.get(`verifications_passed:${integrationId}:*`) || 0;
    const verificationFailed = this.counters.get(`verifications_failed:${integrationId}:*`) || 0;
    const recoveries = this.counters.get(`recoveries_success:${integrationId}`) || 0;
    const recoveryFailed = this.counters.get(`recoveries_failed:${integrationId}`) || 0;

    return {
      integrationId,
      timeWindowHours: hours,
      executions: {
        total: totalExecutions,
        successful,
        failed,
        successRate: totalExecutions > 0 ? successful / totalExecutions : 0,
      },
      verification: {
        passed: verified,
        failed: verificationFailed,
        rate: (verified + verificationFailed) > 0 ? verified / (verified + verificationFailed) : 0,
      },
      recovery: {
        successful: recoveries,
        failed: recoveryFailed,
        rate: (recoveries + recoveryFailed) > 0 ? recoveries / (recoveries + recoveryFailed) : 0,
      },
      performance: {
        avgExecutionTimeMs: execTime?.avg || 0,
        medianExecutionTimeMs: execTime?.median || 0,
        p95ExecutionTimeMs: execTime?.p95 || 0,
        avgUiInteractions: uiInteractions?.avg || 0,
        ocrUsageRate: ocrUsage?.avg || 0,
      },
    };
  }

  getSystemOverview(hours: number = 1): Record<string, unknown> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    const allIntegrations = new Set<string>();
    this.metrics.forEach(points => {
      points.forEach(p => {
        if (p.timestamp >= since && p.labels.integration_id) {
          allIntegrations.add(p.labels.integration_id);
        }
      });
    });

    const integrationSummaries: Record<string, Record<string, unknown>> = {};
    for (const integrationId of allIntegrations) {
      integrationSummaries[integrationId] = this.getIntegrationSummary(integrationId, hours);
    }

    let totalExecutions = 0;
    let totalSuccessful = 0;
    for (const summary of Object.values(integrationSummaries)) {
      totalExecutions += (summary.executions as Record<string, unknown>).total as number;
      totalSuccessful += (summary.executions as Record<string, unknown>).successful as number;
    }

    return {
      timeWindowHours: hours,
      totalIntegrations: allIntegrations.size,
      totalExecutions,
      overallSuccessRate: totalExecutions > 0 ? totalSuccessful / totalExecutions : 0,
      integrations: integrationSummaries,
    };
  }

  cleanupOldMetrics(): void {
    const cutoff = new Date(Date.now() - this.retentionHours * 60 * 60 * 1000);
    this.metrics.forEach((points, type) => {
      this.metrics.set(type, points.filter(p => p.timestamp >= cutoff));
    });
  }

  exportPrometheusFormat(): string {
    const lines: string[] = [];
    this.counters.forEach((value, key) => {
      lines.push(`# TYPE ${key} counter`);
      lines.push(`${key} ${value}`);
    });
    this.gauges.forEach((value, key) => {
      lines.push(`# TYPE ${key} gauge`);
      lines.push(`${key} ${value}`);
    });
    this.histograms.forEach((values, key) => {
      if (values.length > 0) {
        lines.push(`# TYPE ${key} histogram`);
        lines.push(`${key}_count ${values.length}`);
        lines.push(`${key}_sum ${values.reduce((a, b) => a + b, 0)}`);
        lines.push(`${key}_bucket{le="0.1"} ${values.filter(v => v <= 0.1).length}`);
        lines.push(`${key}_bucket{le="0.5"} ${values.filter(v => v <= 0.5).length}`);
        lines.push(`${key}_bucket{le="1.0"} ${values.filter(v => v <= 1.0).length}`);
        lines.push(`${key}_bucket{le="5.0"} ${values.filter(v => v <= 5.0).length}`);
        lines.push(`${key}_bucket{le="+Inf"} ${values.length}`);
      }
    });
    return lines.join('\n');
  }
}

export const performanceMonitor = new PerformanceMonitor();