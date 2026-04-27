import { Module } from '@nestjs/common';
import { BankService } from './bank.service';
import { RetryService } from './retry.service';

@Module({
  providers: [BankService, RetryService],
  exports: [RetryService, BankService],
})
export class BankModule {}
