import { slackService as slackServiceAuth } from './slack.service.auth';
import { slackService as slackServiceMessaging } from './slack.service.messaging';

export const slackService = {
  ...slackServiceAuth,
  ...slackServiceMessaging,
};
