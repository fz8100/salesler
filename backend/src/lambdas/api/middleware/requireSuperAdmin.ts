import type { Request, Response, NextFunction } from 'express';
import { AuthorizationError } from '@/lib/errors';

export function requireSuperAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth.isSuperAdmin) {
    return next(new AuthorizationError('Superadmin required'));
  }
  next();
}
