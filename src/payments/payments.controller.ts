import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Headers,
  UseGuards,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import {
  CurrentUser,
  AuthenticatedUser,
} from '../common/decorators/current-user.decorator';

@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  async createPayment(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePaymentDto,
    @Headers('idempotency-key') idempotencyKey: string,
    @Headers('x-correlation-id') correlationId?: string,
  ) {
    if (!idempotencyKey) {
      throw new BadRequestException(
        'Idempotency-Key header is required for payment requests',
      );
    }

    const corrId = correlationId || randomUUID();

    return this.paymentsService.processPayment(
      user.userId,
      dto,
      idempotencyKey,
      corrId,
    );
  }

  @Get()
  async listTransactions(@CurrentUser() user: AuthenticatedUser) {
    return this.paymentsService.getUserTransactions(user.userId);
  }

  @Get(':id')
  async getTransaction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const txn = await this.paymentsService.getTransaction(id, user.userId);
    if (!txn) {
      throw new NotFoundException('Transaction not found');
    }
    return txn;
  }

  @Get(':id/history')
  async getTransactionHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    const result = await this.paymentsService.getTransactionHistory(
      id,
      user.userId,
    );
    if (!result) {
      throw new NotFoundException('Transaction not found');
    }
    return result;
  }
}
