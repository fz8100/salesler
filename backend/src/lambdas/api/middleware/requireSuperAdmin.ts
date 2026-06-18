import type { Request, Response, NextFunction } from 'express';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { AuthorizationError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';

export async function requireSuperAdmin(req: Request, _res: Response, next: NextFunction) {
  if (
    !req.auth.isSuperAdmin ||
    !env.SUPERADMIN_USER_IDS.includes(req.auth.userId)
  ) {
    // Fire-and-forget audit log for denied attempt
    auditLog(req.auth, {
      eventType: 'admin.access_denied',
      metadata: { path: req.path, method: req.method },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { error: (err as Error).message }); });
    return next(new AuthorizationError('Superadmin required'));
  }
  next();
}
