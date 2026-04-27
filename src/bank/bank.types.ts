export enum BankErrorCode {
  INSUFFICIENT_FUNDS = 'INSUFFICIENT_FUNDS',
  INVALID_CARD = 'INVALID_CARD',
  CARD_EXPIRED = 'CARD_EXPIRED',
  NETWORK_TIMEOUT = 'NETWORK_TIMEOUT',
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  CONNECTION_ERROR = 'CONNECTION_ERROR',
  SERVER_ERROR = 'SERVER_ERROR',
  DECLINED_BY_ISSUER = 'DECLINED_BY_ISSUER',
}

export interface BankAuthResponse {
  success: boolean;
  authorizationCode?: string;
  errorCode?: BankErrorCode;
  errorMessage?: string;
}

const RETRYABLE_ERRORS = new Set<BankErrorCode>([
  BankErrorCode.NETWORK_TIMEOUT,
  BankErrorCode.RATE_LIMIT_EXCEEDED,
  BankErrorCode.CONNECTION_ERROR,
  BankErrorCode.SERVER_ERROR,
]);

export function isRetryableError(code: BankErrorCode): boolean {
  return RETRYABLE_ERRORS.has(code);
}
