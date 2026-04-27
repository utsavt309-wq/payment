import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { Observable, of, from, throwError } from 'rxjs';
import { mergeMap, catchError } from 'rxjs/operators';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IdempotencyKey } from '../../payments/entities/idempotency-key.entity';

const KEY_TTL_HOURS = 24;

/**
 * DB-backed idempotency interceptor.
 *
 * Checks for an existing idempotency key in PostgreSQL before processing.
 * - If the key exists and is completed: returns the cached response.
 * - If the key exists and is still processing: returns 409 Conflict.
 * - If the key doesn't exist: inserts a row, processes the request, and caches the response.
 *
 * Uses mergeMap (not tap) so the DB write completes before the response is
 * sent to the client. This prevents a race where a second request arrives
 * before the first's cache entry is visible.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);

  constructor(
    @InjectRepository(IdempotencyKey)
    private readonly idempotencyRepo: Repository<IdempotencyKey>,
  ) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    const request = context.switchToHttp().getRequest();

    if (request.method !== 'POST') {
      return next.handle();
    }

    const key = request.headers['idempotency-key'];
    if (!key) {
      return next.handle();
    }

    const userId = request.user?.userId;
    if (!userId) {
      return next.handle();
    }

    const existing = await this.idempotencyRepo.findOne({
      where: { key, userId },
    });

    if (existing) {
      if (existing.status === 'completed' && existing.responseBody) {
        this.logger.log({
          message: 'Returning cached idempotent response',
          key,
          userId,
        });
        const response = context.switchToHttp().getResponse();
        response.status(existing.statusCode || 200);
        return of(existing.responseBody);
      }

      // Stale 'processing' row past its expiry -- clean it up and retry
      if (existing.status === 'processing' && existing.expiresAt < new Date()) {
        await this.idempotencyRepo.delete({ id: existing.id });
      } else if (existing.status === 'processing') {
        throw new ConflictException(
          'A request with this idempotency key is already being processed',
        );
      }

      // 'completed' with null responseBody is an edge case -- treat as stale
      if (existing.status === 'completed' && !existing.responseBody) {
        await this.idempotencyRepo.delete({ id: existing.id });
      }
    }

    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + KEY_TTL_HOURS);

    try {
      await this.idempotencyRepo.save(
        this.idempotencyRepo.create({
          key,
          userId,
          status: 'processing',
          expiresAt,
          responseBody: null,
          statusCode: null,
        }),
      );
    } catch (err: unknown) {
      const pgError = err as { code?: string };
      if (pgError.code === '23505') {
        // Another instance won the insert race -- re-read the row
        const raceWinner = await this.idempotencyRepo.findOne({
          where: { key, userId },
        });
        if (raceWinner?.status === 'completed' && raceWinner.responseBody) {
          const response = context.switchToHttp().getResponse();
          response.status(raceWinner.statusCode || 200);
          return of(raceWinner.responseBody);
        }
        throw new ConflictException(
          'A request with this idempotency key is already being processed',
        );
      }
      throw err;
    }

    return next.handle().pipe(
      mergeMap(async (responseBody) => {
        const httpResponse = context.switchToHttp().getResponse();
        await this.idempotencyRepo.update(
          { key, userId },
          {
            status: 'completed',
            responseBody: responseBody as any,
            statusCode: httpResponse.statusCode,
          },
        );
        return responseBody;
      }),
      catchError((err) => {
        // Fire-and-forget cleanup so the key can be retried
        this.idempotencyRepo.delete({ key, userId }).catch(() => {});
        return throwError(() => err);
      }),
    );
  }
}
