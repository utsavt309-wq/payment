import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { BankAuthResponse, BankErrorCode } from './bank.types';

/**
 * Mock bank service simulating card network behavior.
 *
 * Success rate: ~85%
 * Failure distribution (of the remaining 15%):
 *   - Insufficient funds: ~53% (8% overall)
 *   - Invalid card: ~13% (2% overall)
 *   - Card expired: ~13% (2% overall)
 *   - Network timeout: ~13% (2% overall)
 *   - Rate limit exceeded: ~7% (1% overall)
 */
@Injectable()
export class BankService {
  private readonly logger = new Logger(BankService.name);

  async authorize(
    _cardToken: string,
    amount: number,
    correlationId: string,
  ): Promise<BankAuthResponse> {
    const latency = this.randomLatency();
    await this.sleep(latency);

    this.logger.log({
      message: 'Bank API call completed',
      correlationId,
      latencyMs: latency,
      amount,
    });

    const roll = Math.random() * 100;

    if (roll < 85) {
      const authCode = crypto.randomBytes(8).toString('hex').toUpperCase();
      return { success: true, authorizationCode: authCode };
    }

    return this.generateFailure(roll);
  }

  private generateFailure(roll: number): BankAuthResponse {
    if (roll < 93) {
      return {
        success: false,
        errorCode: BankErrorCode.INSUFFICIENT_FUNDS,
        errorMessage: 'Insufficient funds in account',
      };
    }
    if (roll < 95) {
      return {
        success: false,
        errorCode: BankErrorCode.INVALID_CARD,
        errorMessage: 'Card number is not valid',
      };
    }
    if (roll < 97) {
      return {
        success: false,
        errorCode: BankErrorCode.CARD_EXPIRED,
        errorMessage: 'Card has expired',
      };
    }
    if (roll < 99) {
      return {
        success: false,
        errorCode: BankErrorCode.NETWORK_TIMEOUT,
        errorMessage: 'Network timeout communicating with issuer',
      };
    }
    return {
      success: false,
      errorCode: BankErrorCode.RATE_LIMIT_EXCEEDED,
      errorMessage: 'Rate limit exceeded at card network',
    };
  }

  private randomLatency(): number {
    return Math.floor(Math.random() * 2900) + 100;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
