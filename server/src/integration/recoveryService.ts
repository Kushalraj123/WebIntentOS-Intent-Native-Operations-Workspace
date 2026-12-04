import { IntegrationMethod, RecoveryAction, ExecutionRequest, ExecutionResult, ExecutionContext, VerificationResult } from './types.js';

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

export class RecoveryService {
  private errorClassifiers: Array<(error: Error, context: Record<string, unknown>) => ErrorClassification> = [
    this.classifyNetworkError.bind(this),
    this.classifyAuthError.bind(this),
    this.classifyUiError.bind(this),
    this.classifyOcrError.bind(this),
    this.classifyPermissionError.bind(this),
    this.classifyVerificationError.bind(this),
    this.classifyTimeoutError.bind(this),
    this.classifyGenericError.bind(this),
  ];
  private recoveryHistory: Map<string, RecoveryAttempt[]> = new Map();
  private maxRecoveryAttempts = 3;

  classifyError(error: Error, context: Record<string, unknown>): ErrorClassification {
    for (const classifier of this.errorClassifiers) {
      const classification = classifier(error, context);
      if (classification.category !== ErrorCategory.UNKNOWN) {
        return classification;
      }
    }

    return {
      category: ErrorCategory.UNKNOWN,
      severity: 'medium',
      retryable: false,
      recoverable: false,
      suggestedStrategy: RecoveryStrategy.STOP,
      requiresUserInput: false,
      userMessage: 'An unknown error occurred',
    };
  }

  private classifyNetworkError(error: Error, context: Record<string, unknown>): ErrorClassification {
    const message = error.message.toLowerCase();
    if (['timeout', 'connection', 'network', 'econnrefused', 'etimedout', 'dns'].some(k => message.includes(k))) {
      return {
        category: ErrorCategory.NETWORK_FAILURE,
        severity: 'medium',
        retryable: true,
        recoverable: true,
        suggestedStrategy: RecoveryStrategy.RETRY,
        requiresUserInput: false,
        userMessage: 'Network connection issue detected. Retrying...',
      };
    }
    return { category: ErrorCategory.UNKNOWN, severity: 'medium', retryable: false, recoverable: false, suggestedStrategy: RecoveryStrategy.STOP, requiresUserInput: false, userMessage: '' };
  }

  private classifyAuthError(error: Error, context: Record<string, unknown>): ErrorClassification {
    const message = error.message.toLowerCase();
    const status = context.http_status as number || 0;

    if (status === 401 || message.includes('unauthorized') || message.includes('invalid token')) {
      return {
        category: ErrorCategory.LOGIN_EXPIRED,
        severity: 'high',
        retryable: false,
        recoverable: true,
        suggestedStrategy: RecoveryStrategy.SWITCH_METHOD,
        suggestedMethod: 'human_assisted',
        requiresUserInput: true,
        userMessage: 'Authentication expired. Please log in again.',
      };
    }
    if (status === 403 || message.includes('forbidden') || message.includes('permission denied')) {
      return {
        category: ErrorCategory.PERMISSION_DENIED,
        severity: 'high',
        retryable: false,
        recoverable: false,
        suggestedStrategy: RecoveryStrategy.STOP,
        requiresUserInput: true,
        userMessage: 'Permission denied. Contact administrator.',
      };
    }
    return { category: ErrorCategory.UNKNOWN, severity: 'medium', retryable: false, recoverable: false, suggestedStrategy: RecoveryStrategy.STOP, requiresUserInput: false, userMessage: '' };
  }

  private classifyUiError(error: Error, context: Record<string, unknown>): ErrorClassification {
    const message = error.message.toLowerCase();
    if (['element not found', 'no such element', 'unable to locate'].some(k => message.includes(k))) {
      return {
        category: ErrorCategory.UI_ELEMENT_NOT_FOUND,
        severity: 'medium',
        retryable: true,
        recoverable: true,
        suggestedStrategy: RecoveryStrategy.RETRY,
        requiresUserInput: false,
        userMessage: 'UI element not found. Retrying with updated selectors...',
      };
    }
    if (['application not responding', 'hung', 'frozen'].some(k => message.includes(k))) {
      return {
        category: ErrorCategory.APPLICATION_NOT_RESPONDING,
        severity: 'high',
        retryable: true,
        recoverable: true,
        suggestedStrategy: RecoveryStrategy.RETRY,
        requiresUserInput: false,
        userMessage: 'Application not responding. Waiting for recovery...',
      };
    }
    if (message.includes('unexpected') && message.includes('screen')) {
      return {
        category: ErrorCategory.UNEXPECTED_SCREEN,
        severity: 'medium',
        retryable: true,
        recoverable: true,
        suggestedStrategy: RecoveryStrategy.REVALIDATE_STATE,
        requiresUserInput: false,
        userMessage: 'Unexpected screen detected. Revalidating application state...',
      };
    }
    return { category: ErrorCategory.UNKNOWN, severity: 'medium', retryable: false, recoverable: false, suggestedStrategy: RecoveryStrategy.STOP, requiresUserInput: false, userMessage: '' };
  }

  private classifyOcrError(error: Error, context: Record<string, unknown>): ErrorClassification {
    const message = error.message.toLowerCase();
    if (message.includes('confidence') && (message.includes('low') || message.includes('below'))) {
      return {
        category: ErrorCategory.OCR_CONFIDENCE_LOW,
        severity: 'medium',
        retryable: true,
        recoverable: true,
        suggestedStrategy: RecoveryStrategy.SWITCH_METHOD,
        suggestedMethod: 'accessibility_automation',
        requiresUserInput: false,
        userMessage: 'OCR confidence too low. Switching to accessibility automation...',
      };
    }
    return { category: ErrorCategory.UNKNOWN, severity: 'medium', retryable: false, recoverable: false, suggestedStrategy: RecoveryStrategy.STOP, requiresUserInput: false, userMessage: '' };
  }

  private classifyPermissionError(error: Error, context: Record<string, unknown>): ErrorClassification {
    const message = error.message.toLowerCase();
    if (['permission', 'unauthorized', 'forbidden'].some(k => message.includes(k))) {
      return {
        category: ErrorCategory.PERMISSION_DENIED,
        severity: 'high',
        retryable: false,
        recoverable: false,
        suggestedStrategy: RecoveryStrategy.STOP,
        requiresUserInput: true,
        userMessage: 'Insufficient permissions for this operation.',
      };
    }
    return { category: ErrorCategory.UNKNOWN, severity: 'medium', retryable: false, recoverable: false, suggestedStrategy: RecoveryStrategy.STOP, requiresUserInput: false, userMessage: '' };
  }

  private classifyVerificationError(error: Error, context: Record<string, unknown>): ErrorClassification {
    const message = error.message.toLowerCase();
    if (['verif', 'mismatch', 'not match'].some(k => message.includes(k))) {
      return {
        category: ErrorCategory.VERIFICATION_FAILURE,
        severity: 'high',
        retryable: true,
        recoverable: true,
        suggestedStrategy: RecoveryStrategy.REVALIDATE_STATE,
        requiresUserInput: false,
        userMessage: 'State verification failed. Revalidating...',
      };
    }
    return { category: ErrorCategory.UNKNOWN, severity: 'medium', retryable: false, recoverable: false, suggestedStrategy: RecoveryStrategy.STOP, requiresUserInput: false, userMessage: '' };
  }

  private classifyTimeoutError(error: Error, context: Record<string, unknown>): ErrorClassification {
    const message = error.message.toLowerCase();
    if (message.includes('timeout') || message.includes('timed out')) {
      return {
        category: ErrorCategory.TIMEOUT,
        severity: 'medium',
        retryable: true,
        recoverable: true,
        suggestedStrategy: RecoveryStrategy.RETRY,
        requiresUserInput: false,
        userMessage: 'Operation timed out. Retrying with longer timeout...',
      };
    }
    return { category: ErrorCategory.UNKNOWN, severity: 'medium', retryable: false, recoverable: false, suggestedStrategy: RecoveryStrategy.STOP, requiresUserInput: false, userMessage: '' };
  }

  private classifyGenericError(error: Error, context: Record<string, unknown>): ErrorClassification {
    return { category: ErrorCategory.UNKNOWN, severity: 'medium', retryable: false, recoverable: false, suggestedStrategy: RecoveryStrategy.STOP, requiresUserInput: false, userMessage: '' };
  }

  async attemptRecovery(
    request: ExecutionRequest,
    error: Error,
    execResult: ExecutionResult,
    context: ExecutionContext
  ): Promise<RecoveryAction> {
    const errorContext = {
      http_status: (error as unknown as { status?: number }).status || 0,
      action_id: request.actionId,
      integration_id: request.integrationId,
      method: context.sharedState.get('integration_method'),
    };

    const classification = this.classifyError(error, errorContext);

    console.warn(`Error classified: ${classification.category} - ${classification.userMessage}`);

    const attemptId = `rec_${Date.now()}`;
    const attempt: RecoveryAttempt = {
      attemptId,
      errorCategory: classification.category,
      strategy: classification.suggestedStrategy,
      timestamp: new Date(),
      success: false,
      details: `Attempting ${classification.suggestedStrategy} for ${classification.category}`,
    };

    this.recordAttempt(request.integrationId, attempt);

    const attemptCount = this.recoveryHistory.get(request.integrationId)?.length || 0;
    if (attemptCount >= this.maxRecoveryAttempts) {
      console.error(`Max recovery attempts reached for ${request.integrationId}`);
      return {
        type: 'stop',
        reason: `Maximum recovery attempts (${this.maxRecoveryAttempts}) exceeded`,
        requiresUserInput: true,
      };
    }

    if (!classification.retryable && !classification.recoverable) {
      return {
        type: 'stop',
        reason: `Error ${classification.category} is not recoverable`,
        requiresUserInput: classification.requiresUserInput,
      };
    }

    switch (classification.suggestedStrategy) {
      case RecoveryStrategy.RETRY:
        return {
          type: 'retry',
          reason: classification.userMessage,
          parameters: { maxRetries: 2, backoffMs: 2000 },
          requiresUserInput: false,
        };

      case RecoveryStrategy.SWITCH_METHOD:
        if (classification.suggestedMethod) {
          return {
            type: 'switch_method',
            reason: classification.userMessage,
            targetMethod: classification.suggestedMethod,
            requiresUserInput: false,
          };
        }
        return {
          type: 'stop',
          reason: 'No alternative method available for switching',
          requiresUserInput: true,
        };

      case RecoveryStrategy.REVALIDATE_STATE:
        return {
          type: 'retry',
          reason: classification.userMessage,
          parameters: { revalidate: true, maxRetries: 1 },
          requiresUserInput: false,
        };

      case RecoveryStrategy.USER_CLARIFICATION:
        return {
          type: 'user_clarification',
          reason: classification.userMessage,
          requiresUserInput: true,
        };

      case RecoveryStrategy.MANUAL_FALLBACK:
        return {
          type: 'manual_fallback',
          reason: 'Automated recovery failed. Manual intervention required.',
          requiresUserInput: true,
        };

      default:
        return {
          type: 'stop',
          reason: `Unhandled recovery strategy: ${classification.suggestedStrategy}`,
          requiresUserInput: true,
        };
    }
  }

  private recordAttempt(integrationId: string, attempt: RecoveryAttempt): void {
    if (!this.recoveryHistory.has(integrationId)) {
      this.recoveryHistory.set(integrationId, []);
    }
    this.recoveryHistory.get(integrationId)!.push(attempt);
  }

  getRecoveryStats(integrationId: string): Record<string, unknown> {
    const attempts = this.recoveryHistory.get(integrationId) || [];
    return {
      totalAttempts: attempts.length,
      successful: attempts.filter(a => a.success).length,
      byCategory: this.countByCategory(attempts),
      byStrategy: this.countByStrategy(attempts),
    };
  }

  private countByCategory(attempts: RecoveryAttempt[]): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const a of attempts) {
      counts[a.errorCategory] = (counts[a.errorCategory] || 0) + 1;
    }
    return counts;
  }

  private countByStrategy(attempts: RecoveryAttempt[]): Record<string, number> {
    const counts: Record<string, number> = {};
    for (const a of attempts) {
      counts[a.strategy] = (counts[a.strategy] || 0) + 1;
    }
    return counts;
  }

  clearHistory(integrationId: string): void {
    this.recoveryHistory.delete(integrationId);
  }
}

export const recoveryService = new RecoveryService();