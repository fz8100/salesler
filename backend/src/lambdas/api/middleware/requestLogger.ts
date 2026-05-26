import type { Request, Response, NextFunction } from 'express';
import { logger } from '@/lib/logger';

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on('finish', () => {
    logger.info('Request', {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - start,
      userId: req.auth?.userId,
      workspaceId: req.auth?.workspaceId,
    });
  });
  next();
}
