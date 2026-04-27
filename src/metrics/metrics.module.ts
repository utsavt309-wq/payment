import { Module } from '@nestjs/common';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { PaymentsModule } from '../payments/payments.module';
import { BankModule } from '../bank/bank.module';

@Module({
  imports: [PaymentsModule, BankModule],
  controllers: [MetricsController],
  providers: [MetricsService],
})
export class MetricsModule {}
