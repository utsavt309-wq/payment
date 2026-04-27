import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { Transaction, TransactionStatus } from './entities/transaction.entity';
import { TransactionHistory } from './entities/transaction-history.entity';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { CardsService } from '../cards/cards.service';
import { RetryService } from '../bank/retry.service';
import {
  validateTransition,
} from './state-machine/transaction-state';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly txnRepo: Repository<Transaction>,
    @InjectRepository(TransactionHistory)
    private readonly historyRepo: Repository<TransactionHistory>,
    private readonly cardsService: CardsService,
    private readonly retryService: RetryService,
    private readonly dataSource: DataSource,
  ) {}

  async processPayment(
    userId: string,
    dto: CreatePaymentDto,
    idempotencyKey: string,
    correlationId: string,
  ) {
    await this.cardsService.verifyCardOwnership(dto.cardToken, userId);

    // Scope idempotency check to this user
    const existing = await this.txnRepo.findOne({
      where: { idempotencyKey, userId },
    });
    if (existing) {
      return this.formatResponse(existing);
    }

    return this.executePayment(userId, dto, idempotencyKey, correlationId);
  }

  private async executePayment(
    userId: string,
    dto: CreatePaymentDto,
    idempotencyKey: string,
    correlationId: string,
  ) {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction('READ COMMITTED');

    try {
      // Advisory lock keyed on idempotency key to serialize concurrent attempts
      const lockKey = this.hashToInt(idempotencyKey);
      await queryRunner.query(`SELECT pg_advisory_xact_lock($1)`, [lockKey]);

      // Double-check after acquiring lock (scoped to user)
      const doubleCheck = await queryRunner.manager.findOne(Transaction, {
        where: { idempotencyKey, userId },
      });
      if (doubleCheck) {
        await queryRunner.commitTransaction();
        return this.formatResponse(doubleCheck);
      }

      let txn = queryRunner.manager.create(Transaction, {
        userId,
        cardToken: dto.cardToken,
        amount: String(dto.amount),
        currency: dto.currency || 'USD',
        status: TransactionStatus.INITIATED,
        idempotencyKey,
        correlationId,
        retryCount: 0,
      });

      txn = await queryRunner.manager.save(txn);
      await this.recordTransition(
        queryRunner.manager,
        txn.id,
        null,
        TransactionStatus.INITIATED,
        'Payment initiated',
      );

      txn = await this.transitionWithManager(
        queryRunner.manager,
        txn,
        TransactionStatus.PROCESSING,
        'Sending to bank for authorization',
      );

      await queryRunner.commitTransaction();

      // Bank call happens outside the DB transaction to avoid holding
      // the advisory lock during potentially slow external calls (100-3000ms).
      // The row is in PROCESSING state. If the process crashes here, a
      // background reconciliation job would catch stuck PROCESSING rows.
      return this.callBankAndFinalize(txn, correlationId);
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  private async callBankAndFinalize(
    txn: Transaction,
    correlationId: string,
  ) {
    const startTime = Date.now();

    try {
      const result = await this.retryService.authorizeWithRetry(
        txn.cardToken,
        parseFloat(String(txn.amount)),
        correlationId,
      );

      const duration = Date.now() - startTime;
      this.logger.log({
        message: 'Bank authorization completed',
        transactionId: txn.id,
        correlationId,
        durationMs: duration,
        success: result.response.success,
        totalAttempts: result.totalAttempts,
      });

      if (result.response.success) {
        txn.authorizationCode = result.response.authorizationCode || null;
        txn.retryCount = result.totalAttempts - 1;
        txn = await this.transitionDirect(
          txn,
          TransactionStatus.AUTHORIZED,
          'Bank authorized the payment',
        );

        txn = await this.transitionDirect(
          txn,
          TransactionStatus.CAPTURED,
          'Payment captured successfully',
        );
      } else {
        txn.errorCode = result.response.errorCode || null;
        txn.errorMessage = result.response.errorMessage || null;
        txn.retryCount = result.totalAttempts - 1;

        if (result.retriedDueToTransient && !result.response.success) {
          txn = await this.transitionDirect(
            txn,
            TransactionStatus.RETRYING,
            `Retried ${result.totalAttempts - 1} times due to transient error`,
          );
          txn = await this.transitionDirect(
            txn,
            TransactionStatus.FAILED,
            `Failed after ${result.totalAttempts} attempts: ${result.response.errorMessage}`,
          );
        } else {
          txn = await this.transitionDirect(
            txn,
            TransactionStatus.FAILED,
            `Bank declined: ${result.response.errorMessage}`,
          );
        }
      }

      return this.formatResponse(txn);
    } catch (err) {
      this.logger.error({
        message: 'Unexpected error during bank call',
        transactionId: txn.id,
        correlationId,
      });

      txn.errorCode = 'INTERNAL_ERROR';
      txn.errorMessage = 'Unexpected error during payment processing';
      txn = await this.transitionDirect(
        txn,
        TransactionStatus.FAILED,
        'Internal error during bank communication',
      );

      return this.formatResponse(txn);
    }
  }

  /**
   * State transition within an existing EntityManager (for use inside a
   * queryRunner transaction). Both the status update and history row
   * are written atomically.
   */
  private async transitionWithManager(
    manager: EntityManager,
    txn: Transaction,
    to: TransactionStatus,
    reason: string,
  ): Promise<Transaction> {
    validateTransition(txn.status, to);
    const from = txn.status;
    txn.status = to;
    txn = await manager.save(txn);
    await this.recordTransition(manager, txn.id, from, to, reason);
    return txn;
  }

  /**
   * State transition outside of an existing transaction.
   * Opens a short-lived transaction to ensure the status update and
   * history row are written atomically -- no partial writes.
   */
  private async transitionDirect(
    txn: Transaction,
    to: TransactionStatus,
    reason: string,
  ): Promise<Transaction> {
    validateTransition(txn.status, to);
    const from = txn.status;
    txn.status = to;

    await this.dataSource.transaction(async (manager) => {
      txn = await manager.save(txn);
      await manager.save(
        manager.create(TransactionHistory, {
          transactionId: txn.id,
          fromState: from,
          toState: to,
          reason,
        }),
      );
    });

    return txn;
  }

  private async recordTransition(
    manager: EntityManager,
    transactionId: string,
    from: TransactionStatus | null,
    to: TransactionStatus,
    reason: string,
  ) {
    const entry = manager.create(TransactionHistory, {
      transactionId,
      fromState: from,
      toState: to,
      reason,
    });
    await manager.save(entry);
  }

  async getTransaction(transactionId: string, userId: string) {
    const txn = await this.txnRepo.findOne({
      where: { id: transactionId, userId },
    });
    if (!txn) return null;
    return this.formatResponse(txn);
  }

  async getTransactionHistory(transactionId: string, userId: string) {
    const txn = await this.txnRepo.findOne({
      where: { id: transactionId, userId },
    });
    if (!txn) return null;

    const history = await this.historyRepo.find({
      where: { transactionId },
      order: { createdAt: 'ASC' },
    });

    return {
      transaction: this.formatResponse(txn),
      stateHistory: history.map((h) => ({
        fromState: h.fromState,
        toState: h.toState,
        reason: h.reason,
        timestamp: h.createdAt,
      })),
    };
  }

  async getUserTransactions(userId: string) {
    const txns = await this.txnRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    return txns.map((t) => this.formatResponse(t));
  }

  async getTransactionStats() {
    const total = await this.txnRepo.count();
    const succeeded = await this.txnRepo.count({
      where: { status: TransactionStatus.CAPTURED },
    });
    const failed = await this.txnRepo.count({
      where: { status: TransactionStatus.FAILED },
    });

    const avgResult = await this.txnRepo
      .createQueryBuilder('t')
      .select(
        'AVG(EXTRACT(EPOCH FROM (t.updatedAt - t.createdAt)) * 1000)',
        'avgMs',
      )
      .where('t.status IN (:...statuses)', {
        statuses: [TransactionStatus.CAPTURED, TransactionStatus.FAILED],
      })
      .getRawOne();

    return {
      totalTransactions: total,
      successfulTransactions: succeeded,
      failedTransactions: failed,
      successRate: total > 0 ? ((succeeded / total) * 100).toFixed(2) + '%' : '0%',
      averageResponseTimeMs: avgResult?.avgMs
        ? Math.round(parseFloat(avgResult.avgMs))
        : 0,
    };
  }

  private formatResponse(txn: Transaction) {
    return {
      transactionId: txn.id,
      status: txn.status,
      amount: txn.amount,
      currency: txn.currency,
      cardToken: txn.cardToken,
      authorizationCode: txn.authorizationCode,
      errorCode: txn.errorCode,
      errorMessage: txn.errorMessage,
      retryCount: txn.retryCount,
      createdAt: txn.createdAt,
      updatedAt: txn.updatedAt,
    };
  }

  /**
   * Converts a string to a stable 32-bit integer for pg_advisory_xact_lock.
   * DJB2 hash -- not cryptographic, but collisions only cause brief
   * serialization between unrelated payments (no correctness issue).
   */
  private hashToInt(input: string): number {
    let hash = 5381;
    for (let i = 0; i < input.length; i++) {
      hash = ((hash << 5) + hash + input.charCodeAt(i)) & 0x7fffffff;
    }
    return hash;
  }
}
