import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Transaction } from './entities/transaction.entity';
import { TransactionHistory } from './entities/transaction-history.entity';
import { IdempotencyKey } from './entities/idempotency-key.entity';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { CardsModule } from '../cards/cards.module';
import { BankModule } from '../bank/bank.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transaction, TransactionHistory, IdempotencyKey]),
    CardsModule,
    BankModule,
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
