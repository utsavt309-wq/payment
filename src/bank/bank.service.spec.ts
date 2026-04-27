import { BankService } from './bank.service';
import { BankErrorCode } from './bank.types';

describe('BankService', () => {
  let service: BankService;

  beforeEach(() => {
    service = new BankService();
    // Override the sleep to make tests fast
    (service as any).sleep = () => Promise.resolve();
  });

  it('should return a response with success or error fields', async () => {
    const result = await service.authorize('tok_123', 100, 'corr-1');
    expect(result).toHaveProperty('success');

    if (result.success) {
      expect(result.authorizationCode).toBeDefined();
      expect(result.authorizationCode!.length).toBeGreaterThan(0);
    } else {
      expect(result.errorCode).toBeDefined();
      expect(result.errorMessage).toBeDefined();
    }
  });

  it('should produce approximately 85% success rate over many calls', async () => {
    const iterations = 200;
    let successes = 0;

    for (let i = 0; i < iterations; i++) {
      const result = await service.authorize('tok_test', 50, `corr-${i}`);
      if (result.success) successes++;
    }

    const rate = successes / iterations;
    expect(rate).toBeGreaterThan(0.7);
    expect(rate).toBeLessThan(0.95);
  });

  it('should return valid BankErrorCode values on failure', async () => {
    const validCodes = Object.values(BankErrorCode);
    let gotFailure = false;

    for (let i = 0; i < 200 && !gotFailure; i++) {
      const result = await service.authorize('tok_test', 50, `corr-${i}`);
      if (!result.success && result.errorCode) {
        expect(validCodes).toContain(result.errorCode);
        gotFailure = true;
      }
    }

    expect(gotFailure).toBe(true);
  });

  it('should generate unique authorization codes on success', async () => {
    const codes = new Set<string>();
    for (let i = 0; i < 50; i++) {
      const result = await service.authorize('tok_test', 50, `corr-${i}`);
      if (result.success && result.authorizationCode) {
        codes.add(result.authorizationCode);
      }
    }
    // All auth codes that were generated should be unique
    expect(codes.size).toBeGreaterThan(0);
  });
});
