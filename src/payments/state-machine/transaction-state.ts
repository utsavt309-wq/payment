import { TransactionStatus } from '../entities/transaction.entity';

/**
 * Defines allowed state transitions for a transaction.
 * Any transition not in this map is invalid and will be rejected.
 */
const TRANSITION_MAP: Map<TransactionStatus, Set<TransactionStatus>> = new Map([
  [
    TransactionStatus.INITIATED,
    new Set([TransactionStatus.PROCESSING]),
  ],
  [
    TransactionStatus.PROCESSING,
    new Set([
      TransactionStatus.AUTHORIZED,
      TransactionStatus.FAILED,
      TransactionStatus.RETRYING,
    ]),
  ],
  [
    TransactionStatus.RETRYING,
    new Set([TransactionStatus.PROCESSING, TransactionStatus.FAILED]),
  ],
  [
    TransactionStatus.AUTHORIZED,
    new Set([TransactionStatus.CAPTURED, TransactionStatus.FAILED]),
  ],
  [TransactionStatus.CAPTURED, new Set()],
  [TransactionStatus.FAILED, new Set()],
]);

export class IllegalStateTransitionError extends Error {
  constructor(from: TransactionStatus, to: TransactionStatus) {
    super(`Illegal state transition: ${from} → ${to}`);
    this.name = 'IllegalStateTransitionError';
  }
}

export function validateTransition(
  from: TransactionStatus,
  to: TransactionStatus,
): void {
  const allowed = TRANSITION_MAP.get(from);
  if (!allowed || !allowed.has(to)) {
    throw new IllegalStateTransitionError(from, to);
  }
}

export function isTerminalState(status: TransactionStatus): boolean {
  return (
    status === TransactionStatus.CAPTURED ||
    status === TransactionStatus.FAILED
  );
}
