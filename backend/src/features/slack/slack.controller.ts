import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ok, noContent } from '@/lib/response';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { slackService } from './slack.service';
import {
  channelUpdateSchema,
  slackReplySchema,
  notificationConfigSchema,
} from './slack.schemas';
import { processSlackEvent } from './slack.events';
import { processSlashCommand } from './slack.commands';

const callbackQuerySchema = z.object({
  code: z.string().min(1),
  state: z.string().min(1),
  error: z.string().optional(),
});

const channelIdParamSchema = z.object({
  channelId: z.string().min(1).max(100),
});

const FIVE_MINUTES_S = 5 * 60;

function verifySlackSignature(req: Request): boolean {
  const signingSecret = env.SLACK_SIGNING_SECRET;
  if (!signingSecret) return false;

  const timestamp = req.headers['x-slack-request-timestamp'] as string | undefined;
  const signature = req.headers['x-slack-signature'] as string | undefined;

  if (!timestamp || !signature) return false;

  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > FIVE_MINUTES_S) return false;

  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
  if (!rawBody) return false;

  const baseString = `v0:${timestamp}:${rawBody.toString('utf8')}`;
  const expected = `v0=${createHmac('sha256', signingSecret).update(baseString).digest('hex')}`;

  const sigBuffer = Buffer.from(signature, 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');

  if (sigBuffer.length !== expectedBuffer.length) return false;

  return timingSafeEqual(sigBuffer, expectedBuffer);
}

export const slackController = {
  async getAuthUrl(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const url = await slackService.getAuthUrl(req.auth);
      ok(res, { url });
    } catch (err) {
      next(err);
    }
  },

  async handleCallback(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const errorParam = req.query.error as string | undefined;
      if (errorParam) {
        res.redirect(
          `${env.APP_URL}/settings/integrations?error=${encodeURIComponent(errorParam)}`,
        );
        return;
      }

      const query = callbackQuerySchema.safeParse(req.query);
      if (!query.success) {
        res.redirect(`${env.APP_URL}/settings/integrations?error=missing_params`);
        return;
      }

      const result = await slackService.handleCallback(
        query.data.code,
        query.data.state,
      );
      res.redirect(result.redirectTo);
    } catch {
      res.redirect(`${env.APP_URL}/settings/integrations?error=callback_failed`);
    }
  },

  async getStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const status = await slackService.getStatus(req.auth);
      ok(res, status);
    } catch (err) {
      next(err);
    }
  },

  async listChannels(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const channels = await slackService.listChannels(req.auth);
      ok(res, { channels });
    } catch (err) {
      next(err);
    }
  },

  async updateChannel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = channelIdParamSchema.parse(req.params);
      const input = channelUpdateSchema.parse(req.body);
      await slackService.updateChannel(req.auth, params.channelId, input);
      ok(res, { message: 'Channel updated' });
    } catch (err) {
      next(err);
    }
  },

  async updateNotificationConfig(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const input = notificationConfigSchema.parse(req.body);
      await slackService.updateNotificationConfig(req.auth, input);
      ok(res, { message: 'Notification config updated' });
    } catch (err) {
      next(err);
    }
  },

  async disconnect(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await slackService.disconnect(req.auth);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  async reply(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = slackReplySchema.parse(req.body);
      const result = await slackService.reply(req.auth, input);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // S18.01: Handle /salesos slash commands from Slack
  async slashCommand(req: Request, res: Response, _next: NextFunction): Promise<void> {
    if (!verifySlackSignature(req)) {
      logger.warn('Slack slash command signature verification failed');
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    const body = req.body as Record<string, string>;
    const { text, team_id, user_id, response_url } = body;

    // Respond immediately — process asynchronously
    res.status(200).json({ response_type: 'ephemeral', text: 'Processing...' });

    setImmediate(() => {
      processSlashCommand({
        text: text ?? '',
        teamId: team_id ?? '',
        userId: user_id ?? '',
        responseUrl: response_url ?? '',
      }).catch((err: unknown) => {
        logger.error('Failed to process slash command', err, { teamId: team_id });
      });
    });
  },

  async webhook(req: Request, res: Response, _next: NextFunction): Promise<void> {
    const body = req.body as Record<string, unknown>;

    // Verify signature for all inbound webhooks (including url_verification)
    if (!verifySlackSignature(req)) {
      logger.warn('Slack webhook signature verification failed');
      res.status(401).json({ error: 'Invalid signature' });
      return;
    }

    // URL verification challenge
    if (body.type === 'url_verification') {
      res.status(200).json({ challenge: body.challenge });
      return;
    }

    // Respond immediately (Slack expects 200 within 3s)
    res.status(200).json({ ok: true });

    // Process asynchronously
    if (body.type === 'event_callback') {
      setImmediate(() => {
        processSlackEvent(body as unknown as Parameters<typeof processSlackEvent>[0]).catch(
          (err: unknown) => {
            logger.error('Failed to process Slack event', err, {
              eventId: body.event_id as string,
            });
          },
        );
      });
    }
  },
};
