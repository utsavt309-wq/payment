import { Injectable } from '@nestjs/common';
import { PaymentsService } from '../payments/payments.service';
import { RetryService } from '../bank/retry.service';

@Injectable()
export class MetricsService {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly retryService: RetryService,
  ) {}

  async collectMetrics() {
    const txnStats = await this.paymentsService.getTransactionStats();
    const circuitBreaker = this.retryService.getCircuitBreaker().getMetrics();

    return {
      transactions: txnStats,
      circuitBreaker,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage().heapUsed,
      timestamp: new Date().toISOString(),
    };
  }
}
