import { Injectable, Logger } from '@nestjs/common';
import { BankAuthResponse, isRetryableError } from './bank.types';
import { BankService } from './bank.service';
import { CircuitBreaker, CircuitBreakerOpenError } from './circuit-breaker';

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 500;
const MAX_DELAY_MS = 10_000;
const MAX_JITTER_MS = 1_000;

export interface RetryResult {
  response: BankAuthResponse;
  totalAttempts: number;
  retriedDueToTransient: boolean;
}

@Injectable()
export class RetryService {
  private readonly logger = new Logger(RetryService.name);
  private readonly circuitBreaker: CircuitBreaker;

  constructor(private readonly bankService: BankService) {
    this.circuitBreaker = new CircuitBreaker({
      failureThreshold: 5,
      resetTimeoutMs: 30_000,
      halfOpenMaxAttempts: 2,
    });
  }

  getCircuitBreaker(): CircuitBreaker {
    return this.circuitBreaker;
  }

  async authorizeWithRetry(
    cardToken: string,
    amount: number,
    correlationId: string,
  ): Promise<RetryResult> {
    let lastResponse: BankAuthResponse | null = null;
    let attempt = 0;

    while (attempt <= MAX_RETRIES) {
      attempt++;

      try {
        const response = await this.circuitBreaker.execute(() =>
          this.bankService.authorize(cardToken, amount, correlationId),
        );

        if (response.success) {
          return {
            response,
            totalAttempts: attempt,
            retriedDueToTransient: attempt > 1,
          };
        }

        lastResponse = response;

        if (response.errorCode && !isRetryableError(response.errorCode)) {
          this.logger.log({
            message: 'Non-retryable error, failing immediately',
            errorCode: response.errorCode,
            correlationId,
            attempt,
          });
          return {
            response,
            totalAttempts: attempt,
            retriedDueToTransient: false,
          };
        }

        if (attempt > MAX_RETRIES) break;

        const delay = this.calculateBackoff(attempt);
        this.logger.warn({
          message: 'Retrying after transient error',
          errorCode: response.errorCode,
          correlationId,
          attempt,
          nextRetryInMs: delay,
        });

        await this.sleep(delay);
      } catch (err) {
        if (err instanceof CircuitBreakerOpenError) {
          this.logger.warn({
            message: 'Circuit breaker open, cannot retry',
            correlationId,
            attempt,
          });
          return {
            response: {
              success: false,
              errorCode: undefined,
              errorMessage: 'Service temporarily unavailable (circuit breaker open)',
            },
            totalAttempts: attempt,
            retriedDueToTransient: attempt > 1,
          };
        }
        throw err;
      }
    }

    this.logger.error({
      message: `All ${MAX_RETRIES} retries exhausted`,
      correlationId,
      lastErrorCode: lastResponse?.errorCode,
    });

    return {
      response: lastResponse || {
        success: false,
        errorMessage: 'Max retries exceeded',
      },
      totalAttempts: attempt,
      retriedDueToTransient: true,
    };
  }

  private calculateBackoff(attempt: number): number {
    const exponential = BASE_DELAY_MS * Math.pow(2, attempt - 1);
    const jitter = Math.floor(Math.random() * MAX_JITTER_MS);
    return Math.min(exponential + jitter, MAX_DELAY_MS);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
