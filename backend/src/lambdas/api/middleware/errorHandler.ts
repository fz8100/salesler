import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { error as errResponse } from '@/lib/response';
import { MESSAGES } from '@/lib/messages';

// Express requires 4-argument signature to identify error handlers
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const ve = new ValidationError('Invalid input', err.flatten().fieldErrors);
    return errResponse(res, ve.statusCode, ve.code, ve.message, ve.details);
  }

  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, err, { code: err.code, path: req.path });
    } else {
      logger.info('Handled error', { code: err.code, path: req.path, message: err.message });
    }
    return errResponse(res, err.statusCode, err.code, err.message, err.details);
  }

  logger.error('Unhandled error', err, { path: req.path });
  return errResponse(res, 500, 'INTERNAL_ERROR', MESSAGES.errors.somethingWentWrong);
}
