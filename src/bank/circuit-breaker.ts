import { Logger } from '@nestjs/common';

export enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

interface CircuitBreakerOptions {
  failureThreshold: number;
  resetTimeoutMs: number;
  halfOpenMaxAttempts: number;
}

const DEFAULT_OPTIONS: CircuitBreakerOptions = {
  failureThreshold: 5,
  resetTimeoutMs: 30_000,
  halfOpenMaxAttempts: 2,
};

/**
 * Circuit breaker wrapping the bank API.
 *
 * CLOSED: requests flow normally. After `failureThreshold` consecutive failures, trips to OPEN.
 * OPEN: all requests fail immediately. After `resetTimeoutMs`, moves to HALF_OPEN.
 * HALF_OPEN: allows `halfOpenMaxAttempts` probe requests. If they succeed, goes back to CLOSED.
 *            If any fails, goes back to OPEN.
 */
export class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failureCount = 0;
  private lastFailureTime = 0;
  private halfOpenAttempts = 0;
  private readonly options: CircuitBreakerOptions;
  private readonly logger = new Logger(CircuitBreaker.name);

  constructor(options?: Partial<CircuitBreakerOptions>) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  getState(): CircuitState {
    this.evaluateState();
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.evaluateState();

    if (this.state === CircuitState.OPEN) {
      this.logger.warn('Circuit breaker is OPEN, rejecting request');
      throw new CircuitBreakerOpenError();
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private evaluateState(): void {
    if (this.state !== CircuitState.OPEN) return;

    const elapsed = Date.now() - this.lastFailureTime;
    if (elapsed >= this.options.resetTimeoutMs) {
      this.logger.log('Circuit breaker transitioning to HALF_OPEN');
      this.state = CircuitState.HALF_OPEN;
      this.halfOpenAttempts = 0;
    }
  }

  private onSuccess(): void {
    if (this.state === CircuitState.HALF_OPEN) {
      this.halfOpenAttempts++;
      if (this.halfOpenAttempts >= this.options.halfOpenMaxAttempts) {
        this.logger.log('Circuit breaker closing after successful probes');
        this.state = CircuitState.CLOSED;
        this.failureCount = 0;
      }
    } else {
      this.failureCount = 0;
    }
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();

    if (this.state === CircuitState.HALF_OPEN) {
      this.logger.warn('Probe failed in HALF_OPEN, reopening circuit');
      this.state = CircuitState.OPEN;
      return;
    }

    if (this.failureCount >= this.options.failureThreshold) {
      this.logger.warn(
        `Circuit breaker tripped after ${this.failureCount} failures`,
      );
      this.state = CircuitState.OPEN;
    }
  }

  /** Exposed for metrics */
  getMetrics() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      lastFailureTime: this.lastFailureTime
        ? new Date(this.lastFailureTime).toISOString()
        : null,
    };
  }
}

export class CircuitBreakerOpenError extends Error {
  constructor() {
    super('Circuit breaker is open, request rejected');
    this.name = 'CircuitBreakerOpenError';
  }
}
