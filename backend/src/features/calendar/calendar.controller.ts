import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { GetCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { ok, noContent } from '@/lib/response';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { ddb, TABLE } from '@/lib/ddb';
import { calendarService } from './calendar.service';
import {
  configUpdateSchema,
  linkDealSchema,
  eventsQuerySchema,
} from './calendar.schemas';

const callbackQuerySchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
  error: z.string().optional(),
});

const eventIdParamSchema = z.object({
  eventId: z.string().min(1).max(500),
});

export const calendarController = {
  async getAuthUrl(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const redirectTo = typeof req.query.redirectTo === 'string'
        ? req.query.redirectTo
        : undefined;
      const url = await calendarService.getAuthUrl(req.auth, redirectTo);
      ok(res, { url });
    } catch (err) {
      next(err);
    }
  },

  async handleCallback(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      // Google sends error param when user denies consent
      const errorParam = req.query.error as string | undefined;
      if (errorParam) {
        // Try to extract redirectTo from state nonce in DDB
        let redirectBase = `${env.APP_URL}/settings/integrations`;
        const stateParam = req.query.state as string | undefined;
        if (stateParam) {
          try {
            const stateKey = `OAUTH_STATE#${stateParam}`;
            const { Item } = await ddb.send(
              new GetCommand({
                TableName: TABLE,
                Key: { PK: stateKey, SK: stateKey },
              }),
            );
            if (Item?.redirectTo && (Item.redirectTo as string).startsWith(env.APP_URL)) {
              redirectBase = Item.redirectTo as string;
            }
            // Clean up the consumed state nonce
            await ddb.send(
              new DeleteCommand({
                TableName: TABLE,
                Key: { PK: stateKey, SK: stateKey },
              }),
            );
          } catch {
            // State lookup failed, use default redirect
          }
        }
        const separator = redirectBase.includes('?') ? '&' : '?';
        res.redirect(
          `${redirectBase}${separator}error=${encodeURIComponent(errorParam)}`,
        );
        return;
      }

      const query = callbackQuerySchema.safeParse(req.query);
      if (!query.success) {
        res.redirect(`${env.APP_URL}/settings/integrations?error=missing_params`);
        return;
      }

      const result = await calendarService.handleCallback(
        query.data.code,
        query.data.state,
      );
      res.redirect(result.redirectTo);
    } catch (err) {
      logger.error('Calendar OAuth callback failed', err instanceof Error ? err : new Error(String(err)));
      res.redirect(`${env.APP_URL}/settings/integrations?error=callback_failed`);
    }
  },

  async getStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const status = await calendarService.getStatus(req.auth);
      ok(res, status);
    } catch (err) {
      next(err);
    }
  },

  async listCalendars(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const calendars = await calendarService.listCalendars(req.auth);
      ok(res, { calendars });
    } catch (err) {
      next(err);
    }
  },

  async updateConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = configUpdateSchema.parse(req.body);
      await calendarService.updateConfig(req.auth, input);
      ok(res, { message: 'Config updated' });
    } catch (err) {
      next(err);
    }
  },

  async disconnect(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await calendarService.disconnect(req.auth);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  async getEvents(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = eventsQuerySchema.parse(req.query);
      const events = await calendarService.getEvents(req.auth, query.date);
      ok(res, { events });
    } catch (err) {
      next(err);
    }
  },

  async linkDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = eventIdParamSchema.parse(req.params);
      const input = linkDealSchema.parse(req.body);
      await calendarService.linkDeal(req.auth, params.eventId, input);
      ok(res, { message: 'Event linked to deal' });
    } catch (err) {
      next(err);
    }
  },

  async unlinkDeal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = eventIdParamSchema.parse(req.params);
      await calendarService.unlinkDeal(req.auth, params.eventId);
      ok(res, { message: 'Event unlinked from deal' });
    } catch (err) {
      next(err);
    }
  },

  // S17.03: AI-generated prep notes for a calendar event
  async getPrepNotes(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = eventIdParamSchema.parse(req.params);
      const notes = await calendarService.getPrepNotes(req.auth, params.eventId);
      ok(res, { notes });
    } catch (err) {
      next(err);
    }
  },
};
