import { BankErrorCode, isRetryableError } from './bank.types';

describe('Bank Types', () => {
  describe('isRetryableError', () => {
    const retryable = [
      BankErrorCode.NETWORK_TIMEOUT,
      BankErrorCode.RATE_LIMIT_EXCEEDED,
      BankErrorCode.CONNECTION_ERROR,
      BankErrorCode.SERVER_ERROR,
    ];

    const nonRetryable = [
      BankErrorCode.INSUFFICIENT_FUNDS,
      BankErrorCode.INVALID_CARD,
      BankErrorCode.CARD_EXPIRED,
      BankErrorCode.DECLINED_BY_ISSUER,
    ];

    it.each(retryable)('should identify %s as retryable', (code) => {
      expect(isRetryableError(code)).toBe(true);
    });

    it.each(nonRetryable)('should identify %s as NOT retryable', (code) => {
      expect(isRetryableError(code)).toBe(false);
    });
  });
});
