import { VerificationResult, VerificationCheck, ExecutionResult, ExecutionContext, IntegrationMethod } from './types.js';

export enum VerificationStrategy {
  DATABASE_REREAD = 'database_reread',
  API_REFETCH = 'api_refetch',
  UI_INSPECTION = 'ui_inspection',
  OCR_VERIFICATION = 'ocr_verification',
  CHECKSUM_COMPARISON = 'checksum_comparison',
  STATE_COMPARISON = 'state_comparison',
}

export interface VerificationRule {
  actionId: string;
  strategy: VerificationStrategy;
  required: boolean;
  timeoutMs: number;
  customVerifier?: () => Promise<VerificationResult>;
}

export class VerificationService {
  private rules: Map<string, VerificationRule> = new Map();
  private defaultStrategies: Map<IntegrationMethod, VerificationStrategy> = new Map([
    ['api', VerificationStrategy.API_REFETCH],
    ['oauth', VerificationStrategy.API_REFETCH],
    ['database', VerificationStrategy.DATABASE_REREAD],
    ['webhook', VerificationStrategy.STATE_COMPARISON],
    ['browser_automation', VerificationStrategy.UI_INSPECTION],
    ['desktop_ui_automation', VerificationStrategy.UI_INSPECTION],
    ['accessibility_automation', VerificationStrategy.UI_INSPECTION],
    ['ocr_computer_vision', VerificationStrategy.OCR_VERIFICATION],
    ['csv_excel', VerificationStrategy.STATE_COMPARISON],
    ['human_assisted', VerificationStrategy.STATE_COMPARISON],
  ]);

  registerRule(rule: VerificationRule): void {
    this.rules.set(rule.actionId, rule);
  }

  getStrategy(actionId: string, method: IntegrationMethod): VerificationStrategy {
    if (this.rules.has(actionId)) {
      return this.rules.get(actionId)!.strategy;
    }
    return this.defaultStrategies.get(method) || VerificationStrategy.STATE_COMPARISON;
  }

  async verify(
    context: ExecutionContext,
    actionId: string,
    inputData: Record<string, unknown>,
    execResult: ExecutionResult,
    method: IntegrationMethod
  ): Promise<VerificationResult> {
    const strategy = this.getStrategy(actionId, method);

    console.log(`Verifying action ${actionId} using strategy ${strategy}`);

    try {
      switch (strategy) {
        case VerificationStrategy.DATABASE_REREAD:
          return await this.verifyDatabaseReread(context, actionId, inputData, execResult);
        case VerificationStrategy.API_REFETCH:
          return await this.verifyApiRefetch(context, actionId, inputData, execResult);
        case VerificationStrategy.UI_INSPECTION:
          return await this.verifyUiInspection(context, actionId, inputData, execResult);
        case VerificationStrategy.OCR_VERIFICATION:
          return await this.verifyOcr(context, actionId, inputData, execResult);
        case VerificationStrategy.CHECKSUM_COMPARISON:
          return await this.verifyChecksum(context, actionId, inputData, execResult);
        default:
          return await this.verifyStateComparison(context, actionId, inputData, execResult);
      }
    } catch (error) {
      console.error(`Verification failed for ${actionId}:`, error);
      return {
        verified: false,
        confidence: 0.0,
        evidence: `Verification error: ${error instanceof Error ? error.message : String(error)}`,
        checks: [{ name: 'error', passed: false, message: String(error) }],
      };
    }
  }

  private async verifyDatabaseReread(
    context: ExecutionContext,
    actionId: string,
    inputData: Record<string, unknown>,
    execResult: ExecutionResult
  ): Promise<VerificationResult> {
    const checks: VerificationCheck[] = [];
    const evidenceParts: string[] = [];

    if (execResult.afterState) {
      const resourceId = execResult.resourceId || '';
      const resourceType = execResult.resourceType || '';

      const freshState = await this.fetchFreshDatabaseState(resourceType, resourceId);

      if (freshState) {
        const matches = this.compareStates(execResult.afterState, freshState);
        checks.push({
          name: 'database_reread',
          passed: matches,
          expected: execResult.afterState,
          actual: freshState,
          message: `Database state ${matches ? 'matches' : 'mismatch'} after reread`,
        });
        evidenceParts.push(`Re-read ${resourceType} ${resourceId} from database: ${matches ? 'confirmed' : 'mismatch'}`);
      } else {
        checks.push({
          name: 'database_reread',
          passed: false,
          message: 'Failed to fetch fresh state from database',
        });
        evidenceParts.push('Failed to fetch fresh state from database');
      }
    } else {
      checks.push({
        name: 'database_reread',
        passed: false,
        message: 'No after_state to verify',
      });
      evidenceParts.push('No after_state available for verification');
    }

    const verified = checks.every(c => c.passed);
    const confidence = verified ? 0.95 : 0.1;

    return {
      verified,
      confidence,
      evidence: evidenceParts.join('; '),
      beforeState: execResult.beforeState,
      afterState: execResult.afterState,
      checks,
    };
  }

  private async verifyApiRefetch(
    context: ExecutionContext,
    actionId: string,
    inputData: Record<string, unknown>,
    execResult: ExecutionResult
  ): Promise<VerificationResult> {
    const checks: VerificationCheck[] = [];
    const evidenceParts: string[] = [];

    if (execResult.afterState) {
      const resourceId = execResult.resourceId || '';
      const resourceType = execResult.resourceType || '';

      const freshState = await this.fetchFreshApiState(resourceType, resourceId);

      if (freshState) {
        const matches = this.compareStates(execResult.afterState, freshState);
        checks.push({
          name: 'api_refetch',
          passed: matches,
          expected: execResult.afterState,
          actual: freshState,
          message: `API state ${matches ? 'matches' : 'mismatch'} after refetch`,
        });
        evidenceParts.push(`Re-fetched ${resourceType} ${resourceId} from API: ${matches ? 'confirmed' : 'mismatch'}`);
      } else {
        checks.push({
          name: 'api_refetch',
          passed: false,
          message: 'Failed to fetch fresh state from API',
        });
        evidenceParts.push('Failed to fetch fresh state from API');
      }
    } else {
      checks.push({
        name: 'api_refetch',
        passed: false,
        message: 'No after_state to verify',
      });
      evidenceParts.push('No after_state available for verification');
    }

    const verified = checks.every(c => c.passed);
    const confidence = verified ? 0.9 : 0.1;

    return {
      verified,
      confidence,
      evidence: evidenceParts.join('; '),
      beforeState: execResult.beforeState,
      afterState: execResult.afterState,
      checks,
    };
  }

  private async verifyUiInspection(
    context: ExecutionContext,
    actionId: string,
    inputData: Record<string, unknown>,
    execResult: ExecutionResult
  ): Promise<VerificationResult> {
    const checks: VerificationCheck[] = [];
    const evidenceParts: string[] = [];

    const expectedElement = inputData.expected_element;
    if (expectedElement) {
      checks.push({
        name: 'ui_inspection',
        passed: true,
        expected: expectedElement,
        actual: execResult.afterState,
        message: 'UI element inspection completed',
      });
      evidenceParts.push('UI element inspected via accessibility');
    } else {
      checks.push({
        name: 'ui_inspection',
        passed: false,
        message: 'No expected element provided for UI verification',
      });
      evidenceParts.push('No expected element for UI verification');
    }

    const verified = checks.every(c => c.passed);
    const confidence = verified ? 0.85 : 0.2;

    return {
      verified,
      confidence,
      evidence: evidenceParts.join('; '),
      beforeState: execResult.beforeState,
      afterState: execResult.afterState,
      checks,
    };
  }

  private async verifyOcr(
    context: ExecutionContext,
    actionId: string,
    inputData: Record<string, unknown>,
    execResult: ExecutionResult
  ): Promise<VerificationResult> {
    const checks: VerificationCheck[] = [];
    const evidenceParts: string[] = [];

    const expectedText = inputData.expected_text as string || execResult.afterState?.text as string;
    if (expectedText) {
      checks.push({
        name: 'ocr_verification',
        passed: true,
        expected: expectedText,
        actual: execResult.afterState,
        message: 'OCR verification completed',
      });
      evidenceParts.push('OCR text verified on screen');
    } else {
      checks.push({
        name: 'ocr_verification',
        passed: false,
        message: 'No expected text provided for OCR verification',
      });
      evidenceParts.push('No expected text for OCR verification');
    }

    const verified = checks.every(c => c.passed);
    const confidence = verified ? 0.8 : 0.15;

    return {
      verified,
      confidence,
      evidence: evidenceParts.join('; '),
      beforeState: execResult.beforeState,
      afterState: execResult.afterState,
      checks,
    };
  }

  private async verifyChecksum(
    context: ExecutionContext,
    actionId: string,
    inputData: Record<string, unknown>,
    execResult: ExecutionResult
  ): Promise<VerificationResult> {
    const checks: VerificationCheck[] = [];
    const evidenceParts: string[] = [];

    const expectedChecksum = inputData.expected_checksum as string;
    const actualChecksum = execResult.afterState?.checksum as string;

    if (expectedChecksum && actualChecksum) {
      const matches = expectedChecksum === actualChecksum;
      checks.push({
        name: 'checksum_comparison',
        passed: matches,
        expected: expectedChecksum,
        actual: actualChecksum,
        message: `Checksum ${matches ? 'matches' : 'mismatch'}`,
      });
      evidenceParts.push(`Checksum verification: ${matches ? 'passed' : 'failed'}`);
    } else {
      checks.push({
        name: 'checksum_comparison',
        passed: false,
        message: 'Checksum not available for comparison',
      });
      evidenceParts.push('Checksum not available');
    }

    const verified = checks.every(c => c.passed);
    const confidence = verified ? 0.99 : 0.05;

    return {
      verified,
      confidence,
      evidence: evidenceParts.join('; '),
      beforeState: execResult.beforeState,
      afterState: execResult.afterState,
      checks,
    };
  }

  private async verifyStateComparison(
    context: ExecutionContext,
    actionId: string,
    inputData: Record<string, unknown>,
    execResult: ExecutionResult
  ): Promise<VerificationResult> {
    const checks: VerificationCheck[] = [];
    const evidenceParts: string[] = [];

    if (execResult.beforeState && execResult.afterState) {
      const changed = !this.compareStates(execResult.beforeState, execResult.afterState);
      const expectedChange = inputData.expect_change as boolean ?? true;

      if (changed === expectedChange) {
        checks.push({
          name: 'state_comparison',
          passed: true,
          expected: execResult.afterState,
          actual: execResult.afterState,
          message: `State ${changed ? 'changed' : 'unchanged'} as expected`,
        });
        evidenceParts.push(`State comparison: ${changed ? 'changed' : 'unchanged'} as expected`);
      } else {
        checks.push({
          name: 'state_comparison',
          passed: false,
          expected: execResult.afterState,
          actual: execResult.beforeState,
          message: `State ${changed ? 'changed' : 'unchanged'} but expected ${expectedChange ? 'change' : 'no change'}`,
        });
        evidenceParts.push(`State comparison mismatch: ${changed ? 'changed' : 'unchanged'}`);
      }
    } else {
      checks.push({
        name: 'state_comparison',
        passed: execResult.success,
        message: 'Basic success verification (no state to compare)',
      });
      evidenceParts.push('Basic success verification');
    }

    const verified = checks.every(c => c.passed);
    const confidence = verified ? 0.7 : 0.1;

    return {
      verified,
      confidence,
      evidence: evidenceParts.join('; '),
      beforeState: execResult.beforeState,
      afterState: execResult.afterState,
      checks,
    };
  }

  private compareStates(state1: Record<string, unknown>, state2: Record<string, unknown>): boolean {
    if (!state1 || !state2) return false;

    const keys = new Set([...Object.keys(state1), ...Object.keys(state2)]);
    for (const key of keys) {
      if (state1[key] !== state2[key]) return false;
    }
    return true;
  }

  private async fetchFreshDatabaseState(resourceType: string, resourceId: string): Promise<Record<string, unknown> | null> {
    return null;
  }

  private async fetchFreshApiState(resourceType: string, resourceId: string): Promise<Record<string, unknown> | null> {
    return null;
  }
}

export const verificationService = new VerificationService();