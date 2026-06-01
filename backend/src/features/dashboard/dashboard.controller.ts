import type { Request, Response, NextFunction } from 'express';
import { ok } from '@/lib/response';
import { dashboardService } from './dashboard.service';
import { snoozeSchema, preferencesUpdateSchema, attentionQuerySchema, activityQuerySchema } from './dashboard.schemas';

export const dashboardController = {
  // ─── Brief ───

  async getBrief(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const brief = await dashboardService.getBrief(req.auth);
      ok(res, brief);
    } catch (err) {
      next(err);
    }
  },

  async regenerateBrief(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const brief = await dashboardService.regenerateBrief(req.auth);
      ok(res, brief);
    } catch (err) {
      next(err);
    }
  },

  // ─── Attention ───

  async getAttention(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = attentionQuerySchema.parse(req.query);
      const cards = await dashboardService.getAttentionCards(req.auth, query.limit);
      ok(res, cards);
    } catch (err) {
      next(err);
    }
  },

  async snoozeDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = snoozeSchema.parse(req.body);
      await dashboardService.snoozeDeal(req.auth, req.params.dealId, input);
      ok(res, { message: 'Deal snoozed' });
    } catch (err) {
      next(err);
    }
  },

  async dismissDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await dashboardService.dismissDeal(req.auth, req.params.dealId);
      ok(res, { message: 'Deal dismissed' });
    } catch (err) {
      next(err);
    }
  },

  // ─── Reminders ───

  async getReminders(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const reminders = await dashboardService.getReminders(req.auth);
      ok(res, reminders);
    } catch (err) {
      next(err);
    }
  },

  async snoozeReminder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = snoozeSchema.parse(req.body);
      await dashboardService.snoozeReminder(req.auth, req.params.id, input);
      ok(res, { message: 'Reminder snoozed' });
    } catch (err) {
      next(err);
    }
  },

  async dismissReminder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await dashboardService.dismissReminder(req.auth, req.params.id);
      ok(res, { message: 'Reminder dismissed' });
    } catch (err) {
      next(err);
    }
  },

  // ─── Preferences ───

  async getPreferences(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const prefs = await dashboardService.getPreferences(req.auth);
      ok(res, prefs);
    } catch (err) {
      next(err);
    }
  },

  async updatePreferences(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = preferencesUpdateSchema.parse(req.body);
      const prefs = await dashboardService.updatePreferences(req.auth, input);
      ok(res, prefs);
    } catch (err) {
      next(err);
    }
  },

  // ─── Stats ───

  async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await dashboardService.getStats(req.auth);
      ok(res, stats);
    } catch (err) {
      next(err);
    }
  },

  // ─── Activity ───

  async getActivity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = activityQuerySchema.parse(req.query);
      const activity = await dashboardService.getActivity(req.auth, query.limit);
      ok(res, activity);
    } catch (err) {
      next(err);
    }
  },
};
