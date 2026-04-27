import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { requestContextStore } from '../correlation/correlation.store';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const correlationId =
      (req.headers['x-correlation-id'] as string) || crypto.randomUUID();

    res.setHeader('x-correlation-id', correlationId);

    const context = {
      correlationId,
      userId: (req as any).user?.userId,
    };

    requestContextStore.run(context, () => {
      next();
    });
  }
}
