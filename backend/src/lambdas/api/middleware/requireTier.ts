import type { Request, Response, NextFunction } from 'express';
import type { Tier } from '@/constants';
import { TierLimitError } from '@/lib/errors';
import { TIER_ORDER } from '@/features/billing/billing.types';

/**
 * Middleware factory: rejects requests from workspaces below the minimum tier.
 *
 * Usage: `router.post('/ai/suggest', authenticate, requireTier('solo'), controller.suggest)`
 */
export function requireTier(minimumTier: Tier) {
  const minOrder = TIER_ORDER[minimumTier];

  return (req: Request, _res: Response, next: NextFunction) => {
    const userOrder = TIER_ORDER[req.auth.tier] ?? 0;

    if (userOrder < minOrder) {
      return next(
        new TierLimitError(
          `This feature requires the ${minimumTier} plan or higher. Please upgrade.`,
        ),
      );
    }

    next();
  };
}
