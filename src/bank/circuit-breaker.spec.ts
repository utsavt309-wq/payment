import {
  CircuitBreaker,
  CircuitState,
  CircuitBreakerOpenError,
} from './circuit-breaker';

describe('CircuitBreaker', () => {
  let cb: CircuitBreaker;

  beforeEach(() => {
    cb = new CircuitBreaker({
      failureThreshold: 3,
      resetTimeoutMs: 1000,
      halfOpenMaxAttempts: 1,
    });
  });

  it('should start in CLOSED state', () => {
    expect(cb.getState()).toBe(CircuitState.CLOSED);
  });

  it('should stay CLOSED on successful calls', async () => {
    await cb.execute(() => Promise.resolve('ok'));
    await cb.execute(() => Promise.resolve('ok'));
    expect(cb.getState()).toBe(CircuitState.CLOSED);
  });

  it('should trip to OPEN after reaching failure threshold', async () => {
    const fail = () => Promise.reject(new Error('fail'));

    for (let i = 0; i < 3; i++) {
      await cb.execute(fail).catch(() => {});
    }

    expect(cb.getState()).toBe(CircuitState.OPEN);
  });

  it('should reject immediately when OPEN', async () => {
    const fail = () => Promise.reject(new Error('fail'));
    for (let i = 0; i < 3; i++) {
      await cb.execute(fail).catch(() => {});
    }

    await expect(cb.execute(() => Promise.resolve('ok'))).rejects.toThrow(
      CircuitBreakerOpenError,
    );
  });

  it('should transition to HALF_OPEN after reset timeout', async () => {
    const fail = () => Promise.reject(new Error('fail'));
    for (let i = 0; i < 3; i++) {
      await cb.execute(fail).catch(() => {});
    }

    expect(cb.getState()).toBe(CircuitState.OPEN);

    // Wait for reset timeout
    await new Promise((r) => setTimeout(r, 1100));

    expect(cb.getState()).toBe(CircuitState.HALF_OPEN);
  });

  it('should close after successful probe in HALF_OPEN', async () => {
    const fail = () => Promise.reject(new Error('fail'));
    for (let i = 0; i < 3; i++) {
      await cb.execute(fail).catch(() => {});
    }

    await new Promise((r) => setTimeout(r, 1100));
    expect(cb.getState()).toBe(CircuitState.HALF_OPEN);

    await cb.execute(() => Promise.resolve('ok'));
    expect(cb.getState()).toBe(CircuitState.CLOSED);
  });

  it('should reopen on failure during HALF_OPEN', async () => {
    const fail = () => Promise.reject(new Error('fail'));
    for (let i = 0; i < 3; i++) {
      await cb.execute(fail).catch(() => {});
    }

    await new Promise((r) => setTimeout(r, 1100));
    expect(cb.getState()).toBe(CircuitState.HALF_OPEN);

    await cb.execute(fail).catch(() => {});
    expect(cb.getState()).toBe(CircuitState.OPEN);
  });

  it('should reset failure count on success', async () => {
    const fail = () => Promise.reject(new Error('fail'));

    await cb.execute(fail).catch(() => {});
    await cb.execute(fail).catch(() => {});
    await cb.execute(() => Promise.resolve('ok'));
    // failure count reset, should not be OPEN
    await cb.execute(fail).catch(() => {});

    expect(cb.getState()).toBe(CircuitState.CLOSED);
  });

  it('should expose metrics', () => {
    const metrics = cb.getMetrics();
    expect(metrics).toHaveProperty('state', CircuitState.CLOSED);
    expect(metrics).toHaveProperty('failureCount', 0);
    expect(metrics).toHaveProperty('lastFailureTime');
  });
});
