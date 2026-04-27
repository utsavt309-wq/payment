import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { WebhookEvent } from './entities/webhook-event.entity';

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @InjectRepository(WebhookEvent)
    private readonly webhookRepo: Repository<WebhookEvent>,
  ) {}

  async emitEvent(
    transactionId: string,
    eventType: string,
    payload: Record<string, unknown>,
  ): Promise<WebhookEvent> {
    const signature = this.signPayload(payload);

    const event = this.webhookRepo.create({
      transactionId,
      eventType,
      payload,
      signature,
      status: 'pending',
    });

    const saved = await this.webhookRepo.save(event);

    this.logger.log({
      message: 'Webhook event created',
      eventId: saved.id,
      transactionId,
      eventType,
    });

    return saved;
  }

  /**
   * Verifies the HMAC-SHA256 signature of an incoming webhook payload.
   * Uses constant-time comparison to prevent timing attacks.
   */
  verifySignature(
    payload: Record<string, unknown>,
    providedSignature: string,
  ): boolean {
    if (!providedSignature || typeof providedSignature !== 'string') {
      return false;
    }

    const expected = this.signPayload(payload);
    const sigBuffer = Buffer.from(providedSignature, 'hex');
    const expectedBuffer = Buffer.from(expected, 'hex');

    if (sigBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
  }

  /**
   * Processes a webhook whose signature has already been verified by the guard.
   * This method handles the business logic only -- no re-verification.
   */
  async processVerifiedWebhook(
    payload: Record<string, unknown>,
  ): Promise<{ accepted: boolean; message: string }> {
    this.logger.log({
      message: 'Webhook received and verified',
      eventType: payload['eventType'],
    });

    return { accepted: true, message: 'Webhook processed' };
  }

  async getEventsForTransaction(transactionId: string) {
    return this.webhookRepo.find({
      where: { transactionId },
      order: { createdAt: 'ASC' },
    });
  }

  signPayload(payload: Record<string, unknown>): string {
    const secret = process.env.WEBHOOK_SECRET;
    if (!secret) {
      throw new Error('WEBHOOK_SECRET environment variable is not set');
    }
    const body = JSON.stringify(payload);
    return crypto
      .createHmac('sha256', secret)
      .update(body)
      .digest('hex');
  }
}
