import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { getCorrelationId } from '../correlation/correlation.store';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const { method, url } = request;
    const correlationId = getCorrelationId() || request.headers['x-correlation-id'];
    const userId = request.user?.userId || 'anonymous';
    const startTime = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const response = context.switchToHttp().getResponse();
          const duration = Date.now() - startTime;
          this.logger.log({
            timestamp: new Date().toISOString(),
            level: 'info',
            service: 'payment-provider',
            eventType: 'http_request',
            method,
            url,
            statusCode: response.statusCode,
            userId,
            correlationId,
            durationMs: duration,
          });
        },
        error: (err) => {
          const duration = Date.now() - startTime;
          this.logger.error({
            timestamp: new Date().toISOString(),
            level: 'error',
            service: 'payment-provider',
            eventType: 'http_request_error',
            method,
            url,
            statusCode: err.status || 500,
            userId,
            correlationId,
            durationMs: duration,
            error: err.message,
          });
        },
      }),
    );
  }
}
