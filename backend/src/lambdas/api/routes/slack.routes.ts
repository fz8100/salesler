import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { slackController } from '@/features/slack/slack.controller';

export const slackRouter = Router();

// Webhook does NOT require auth (Slack sends events here, verified by signing secret)
slackRouter.post('/webhook', (req, res, next) => slackController.webhook(req, res, next));

// S18.01: Slash commands (no auth — Slack sends directly, verified by signing secret)
slackRouter.post('/commands', (req, res, next) => slackController.slashCommand(req, res, next));

// OAuth callback does NOT require auth (Slack redirects here)
slackRouter.get('/callback', (req, res, next) => slackController.handleCallback(req, res, next));

// Slack is available for all tiers (Free: 1 channel, Solo: 5, Team: unlimited)
// Channel count limits enforced in slack.service.ts
slackRouter.use(authenticate);

slackRouter.get('/auth-url', (req, res, next) => slackController.getAuthUrl(req, res, next));
slackRouter.get('/status', (req, res, next) => slackController.getStatus(req, res, next));
slackRouter.get('/channels', (req, res, next) => slackController.listChannels(req, res, next));
slackRouter.patch('/channels/:channelId', (req, res, next) => slackController.updateChannel(req, res, next));
slackRouter.patch('/notification-config', (req, res, next) => slackController.updateNotificationConfig(req, res, next));
slackRouter.delete('/disconnect', (req, res, next) => slackController.disconnect(req, res, next));
slackRouter.post('/reply', (req, res, next) => slackController.reply(req, res, next));
