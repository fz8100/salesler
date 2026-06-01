import { z } from 'zod';

export const channelUpdateSchema = z.object({
  isMonitored: z.boolean(),
});

export type ChannelUpdateInput = z.infer<typeof channelUpdateSchema>;

export const slackReplySchema = z.object({
  channelId: z.string().min(1).max(100),
  text: z.string().min(1).max(4000),
  threadTs: z.string().max(50).optional(),
});

export type SlackReplyInput = z.infer<typeof slackReplySchema>;

export const notificationConfigSchema = z.object({
  notificationChannelId: z.string().min(1).max(100).nullable(),
});

export type NotificationConfigInput = z.infer<typeof notificationConfigSchema>;
