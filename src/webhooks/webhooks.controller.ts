import {
  Controller,
  Post,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { WebhooksService } from './webhooks.service';
import { WebhookSignatureGuard } from './guards/webhook-signature.guard';

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  /**
   * Incoming webhook endpoint.
   * WebhookSignatureGuard verifies the HMAC-SHA256 signature before
   * the request reaches this handler, so we process directly.
   */
  @Post('incoming')
  @UseGuards(WebhookSignatureGuard)
  @HttpCode(HttpStatus.OK)
  async handleIncomingWebhook(@Body() payload: Record<string, unknown>) {
    return this.webhooksService.processVerifiedWebhook(payload);
  }
}
