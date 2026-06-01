import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { slackController } from '@/features/slack/slack.controller';

export const slackRouter = Router();

// Webhook does NOT require auth (Slack sends events here, verified by signing secret)
slackRouter.post('/webhook', slackController.webhook);

// OAuth callback does NOT require auth (Slack redirects here)
slackRouter.get('/callback', slackController.handleCallback);

// All other routes require authentication
slackRouter.use(authenticate);

slackRouter.get('/auth-url', slackController.getAuthUrl);
slackRouter.get('/status', slackController.getStatus);
slackRouter.get('/channels', slackController.listChannels);
slackRouter.patch('/channels/:channelId', slackController.updateChannel);
slackRouter.patch('/notification-config', slackController.updateNotificationConfig);
slackRouter.delete('/disconnect', slackController.disconnect);
slackRouter.post('/reply', slackController.reply);
