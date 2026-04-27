import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { WebhooksService } from '../webhooks.service';

@Injectable()
export class WebhookSignatureGuard implements CanActivate {
  private readonly logger = new Logger(WebhookSignatureGuard.name);

  constructor(private readonly webhooksService: WebhooksService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const rawSignature = request.headers['x-webhook-signature'];

    // Express can return string[] for duplicate headers
    const signature = Array.isArray(rawSignature)
      ? rawSignature[0]
      : rawSignature;

    if (!signature) {
      this.logger.warn('Missing x-webhook-signature header');
      throw new UnauthorizedException('Missing webhook signature');
    }

    const isValid = this.webhooksService.verifySignature(
      request.body,
      signature,
    );

    if (!isValid) {
      this.logger.warn('Invalid webhook signature received');
      throw new UnauthorizedException('Invalid webhook signature');
    }

    return true;
  }
}
