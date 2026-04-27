import { TransactionStatus } from '../entities/transaction.entity';
import {
  validateTransition,
  IllegalStateTransitionError,
  isTerminalState,
} from './transaction-state';

describe('Transaction State Machine', () => {
  describe('validateTransition', () => {
    const validTransitions: [TransactionStatus, TransactionStatus][] = [
      [TransactionStatus.INITIATED, TransactionStatus.PROCESSING],
      [TransactionStatus.PROCESSING, TransactionStatus.AUTHORIZED],
      [TransactionStatus.PROCESSING, TransactionStatus.FAILED],
      [TransactionStatus.PROCESSING, TransactionStatus.RETRYING],
      [TransactionStatus.RETRYING, TransactionStatus.PROCESSING],
      [TransactionStatus.RETRYING, TransactionStatus.FAILED],
      [TransactionStatus.AUTHORIZED, TransactionStatus.CAPTURED],
      [TransactionStatus.AUTHORIZED, TransactionStatus.FAILED],
    ];

    it.each(validTransitions)(
      'should allow transition from %s to %s',
      (from, to) => {
        expect(() => validateTransition(from, to)).not.toThrow();
      },
    );

    const invalidTransitions: [TransactionStatus, TransactionStatus][] = [
      [TransactionStatus.INITIATED, TransactionStatus.AUTHORIZED],
      [TransactionStatus.INITIATED, TransactionStatus.CAPTURED],
      [TransactionStatus.INITIATED, TransactionStatus.FAILED],
      [TransactionStatus.PROCESSING, TransactionStatus.CAPTURED],
      [TransactionStatus.PROCESSING, TransactionStatus.INITIATED],
      [TransactionStatus.FAILED, TransactionStatus.PROCESSING],
      [TransactionStatus.FAILED, TransactionStatus.CAPTURED],
      [TransactionStatus.CAPTURED, TransactionStatus.FAILED],
      [TransactionStatus.CAPTURED, TransactionStatus.PROCESSING],
      [TransactionStatus.RETRYING, TransactionStatus.AUTHORIZED],
      [TransactionStatus.RETRYING, TransactionStatus.CAPTURED],
    ];

    it.each(invalidTransitions)(
      'should reject transition from %s to %s',
      (from, to) => {
        expect(() => validateTransition(from, to)).toThrow(
          IllegalStateTransitionError,
        );
      },
    );
  });

  describe('isTerminalState', () => {
    it('should identify CAPTURED as terminal', () => {
      expect(isTerminalState(TransactionStatus.CAPTURED)).toBe(true);
    });

    it('should identify FAILED as terminal', () => {
      expect(isTerminalState(TransactionStatus.FAILED)).toBe(true);
    });

    it('should NOT identify INITIATED as terminal', () => {
      expect(isTerminalState(TransactionStatus.INITIATED)).toBe(false);
    });

    it('should NOT identify PROCESSING as terminal', () => {
      expect(isTerminalState(TransactionStatus.PROCESSING)).toBe(false);
    });

    it('should NOT identify RETRYING as terminal', () => {
      expect(isTerminalState(TransactionStatus.RETRYING)).toBe(false);
    });

    it('should NOT identify AUTHORIZED as terminal', () => {
      expect(isTerminalState(TransactionStatus.AUTHORIZED)).toBe(false);
    });
  });
});
