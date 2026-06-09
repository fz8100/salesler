import type { Request, Response, NextFunction } from 'express';
import { ok, created } from '@/lib/response';
import { onboardingService } from './onboarding.service';
import { onboardingAnalyticsService } from './analytics.service';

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

  async startSync(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await onboardingService.startSync(req.auth.userId, req.auth.workspaceId);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async submitFeedback(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { rating, comment } = req.body as { rating?: number; comment?: string };
      if (typeof rating !== 'number' || rating < 1 || rating > 5) {
        res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Rating must be 1-5' } });
        return;
      }
      await onboardingService.submitFeedback(req.auth.userId, req.auth.workspaceId, {
        rating,
        comment: comment?.trim(),
      });
      created(res, { message: 'Feedback submitted' });
    } catch (err) {
      next(err);
    }
  },

  // Fix 5.7: Get aha moments for the current user
  async getAhaMoments(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const moments = await onboardingAnalyticsService.getAhaMoments(req.auth.userId);
      ok(res, { moments });
    } catch (err) {
      next(err);
    }
  },

  // Fix 5.8: Get onboarding step analytics for the current user
  async getStepAnalytics(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const steps = await onboardingAnalyticsService.getStepAnalytics(req.auth.userId);
      ok(res, { steps });
    } catch (err) {
      next(err);
    }
  },
};
