import type { Request, Response, NextFunction } from 'express';
import { ok } from '@/lib/response';
import { onboardingService } from './onboarding.service';

export const onboardingController = {
  async getProgress(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const progress = await onboardingService.getProgress(req.auth.userId);
      ok(res, progress);
    } catch (err) {
      next(err);
    }
  },

  async advance(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await onboardingService.advance(req.auth.userId);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async complete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await onboardingService.complete(req.auth.userId);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },
};
