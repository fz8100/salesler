import type { Request, Response, NextFunction } from 'express';
import { AuthorizationError } from '@/lib/errors';

/** Ensures the authenticated user is the workspace owner. */
export function requireOwner(req: Request, _res: Response, next: NextFunction) {
  if (req.auth.role !== 'owner') {
    return next(new AuthorizationError('Only the workspace owner can perform this action'));
  }
  next();
}
