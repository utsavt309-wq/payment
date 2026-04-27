import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { getCorrelationId } from '../correlation/correlation.store';

const SENSITIVE_FIELDS = new Set([
  'cardNumber',
  'card_number',
  'cvv',
  'cvc',
  'password',
  'passwordHash',
  'encryptedCardNumber',
  'encrypted_card_number',
  'pan',
]);

// Pattern that catches anything resembling a 13-19 digit card number
const PAN_PATTERN = /\b\d{13,19}\b/g;

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const correlationId = getCorrelationId() || request.headers['x-correlation-id'];

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: unknown = 'Internal server error';
    let errorCode = 'INTERNAL_ERROR';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exResponse = exception.getResponse();
      if (typeof exResponse === 'string') {
        message = exResponse;
      } else if (typeof exResponse === 'object' && exResponse !== null) {
        const responseObj = exResponse as Record<string, unknown>;
        // class-validator returns message as string[] -- preserve that
        message = responseObj['message'] ?? message;
        errorCode = (responseObj['error'] as string) || errorCode;
      }
    }

    const sanitizedMessage = this.sanitize(message);

    this.logger.error({
      timestamp: new Date().toISOString(),
      level: 'error',
      service: 'payment-provider',
      eventType: 'unhandled_exception',
      method: request.method,
      url: request.url,
      statusCode: status,
      correlationId,
      userId: (request as any).user?.userId || 'anonymous',
      error: sanitizedMessage,
    });

    response.status(status).json({
      statusCode: status,
      error: errorCode,
      message: sanitizedMessage,
      correlationId,
      timestamp: new Date().toISOString(),
    });
  }

  private sanitize(value: unknown): unknown {
    if (typeof value === 'string') {
      return value.replace(PAN_PATTERN, '***REDACTED***');
    }

    if (Array.isArray(value)) {
      return value.map((item) => this.sanitize(item));
    }

    if (typeof value === 'object' && value !== null) {
      const sanitized: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value)) {
        if (SENSITIVE_FIELDS.has(key)) {
          sanitized[key] = '***REDACTED***';
        } else {
          sanitized[key] = this.sanitize(val);
        }
      }
      return sanitized;
    }

    return value;
  }
}
