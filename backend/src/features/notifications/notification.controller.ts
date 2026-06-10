import type { Request, Response, NextFunction } from 'express';
import { ok, noContent } from '@/lib/response';
import { notificationService } from './notification.service';
import {
  listNotificationsQuerySchema,
  markReadParamsSchema,
  updatePreferencesSchema,
  pushSubscribeSchema,
  unsubscribeSchema,
} from './notification.schemas';

export const notificationController = {
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listNotificationsQuerySchema.parse(req.query);
      const result = await notificationService.list(req.auth, query);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async markRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = markReadParamsSchema.parse(req.params);
      await notificationService.markRead(req.auth, params.id);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  async markAllRead(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await notificationService.markAllRead(req.auth);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  async getPreferences(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const prefs = await notificationService.getPreferences(req.auth);
      ok(res, prefs);
    } catch (err) {
      next(err);
    }
  },

  async updatePreferences(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = updatePreferencesSchema.parse(req.body);
      const updated = await notificationService.updatePreferences(req.auth, input);
      ok(res, updated);
    } catch (err) {
      next(err);
    }
  },

  async subscribePush(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = pushSubscribeSchema.parse(req.body);
      await notificationService.subscribePush(req.auth, input);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  async unreadCount(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const result = await notificationService.getUnreadCount(req.auth);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // S19.04: One-click email unsubscribe (no auth — token-based)
  async unsubscribe(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { token } = unsubscribeSchema.parse(req.body);
      await notificationService.unsubscribe(token);
      ok(res, { success: true });
    } catch (err) {
      next(err);
    }
  },
};
