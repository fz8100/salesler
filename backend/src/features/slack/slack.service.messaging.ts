import { decrypt, encrypt } from '@/lib/crypto';
import { logger } from '@/lib/logger';
import {
  ValidationError,
  TierLimitError,
} from '@/lib/errors';
import { getEffectiveLimit } from '@/constants';
import type { Tier } from '@/constants';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { slackRepository } from './slack.repository';
import { postMessage } from './slack.api';
import type { AuthContext } from '@/features/auth/auth.types';
import type { SlackCredentials, SlackChannelRecord } from './slack.types';
import type {
  ChannelUpdateInput,
  SlackReplyInput,
  NotificationConfigInput,
} from './slack.schemas';
import { requireOwner, findActiveIntegration } from './slack.service.auth';

export const slackService = {
  async listChannels(ctx: AuthContext): Promise<SlackChannelRecord[]> {
    requireOwner(ctx);
    return slackRepository.listChannels(ctx.workspaceId);
  },

  async updateChannel(
    ctx: AuthContext,
    channelId: string,
    input: ChannelUpdateInput,
  ): Promise<void> {
    requireOwner(ctx);

    // Enforce channel limit when enabling monitoring (Free: 1, Solo: 5, Team: unlimited)
    if (input.isMonitored) {
      const limit = getEffectiveLimit(ctx.tier as Tier, 'slack_channels');
      if (limit !== null) {
        const channels = await slackRepository.listChannels(ctx.workspaceId);
        const monitoredCount = channels.filter((c) => c.isMonitored && c.channelId !== channelId).length;
        if (monitoredCount >= limit) {
          throw new TierLimitError(
            `Your ${ctx.tier} plan allows ${limit} monitored Slack channel${limit === 1 ? '' : 's'}. Upgrade to monitor more.`,
          );
        }
      }
    }

    await slackRepository.updateChannelMonitoring(
      ctx.workspaceId,
      channelId,
      input.isMonitored,
    );

    logger.info('Slack channel monitoring updated', {
      workspaceId: ctx.workspaceId,
      channelId,
      isMonitored: input.isMonitored,
    });
  },

  async updateNotificationConfig(
    ctx: AuthContext,
    input: NotificationConfigInput,
  ): Promise<void> {
    requireOwner(ctx);
    const integration = await findActiveIntegration(ctx.workspaceId);

    // M-33: Verify the notification channelId belongs to this workspace
    if (input.notificationChannelId) {
      const channels = await slackRepository.listChannels(ctx.workspaceId);
      const channelBelongsToWorkspace = channels.some(
        (ch) => ch.channelId === input.notificationChannelId,
      );
      if (!channelBelongsToWorkspace) {
        throw new ValidationError(
          'Channel does not belong to this workspace\'s Slack integration',
        );
      }
    }

    const credentials: SlackCredentials = JSON.parse(
      decrypt(integration.encryptedCredentials!),
    );
    credentials.notificationChannelId = input.notificationChannelId ?? undefined;

    await integrationRepository.upsert({
      ...integration,
      encryptedCredentials: encrypt(JSON.stringify(credentials)),
      updatedAt: new Date().toISOString(),
    });

    logger.info('Slack notification config updated', {
      workspaceId: ctx.workspaceId,
      notificationChannelId: input.notificationChannelId,
    });
  },

  async reply(ctx: AuthContext, input: SlackReplyInput): Promise<{ ts: string }> {
    const integration = await findActiveIntegration(ctx.workspaceId);
    const credentials: SlackCredentials = JSON.parse(
      decrypt(integration.encryptedCredentials!),
    );

    // M-33: Verify the channelId belongs to this workspace's Slack integration
    const channels = await slackRepository.listChannels(ctx.workspaceId);
    const channelBelongsToWorkspace = channels.some(
      (ch) => ch.channelId === input.channelId,
    );
    if (!channelBelongsToWorkspace) {
      throw new ValidationError(
        'Channel does not belong to this workspace\'s Slack integration',
      );
    }

    const result = await postMessage(
      credentials.botToken,
      input.channelId,
      input.text,
      { thread_ts: input.threadTs },
    );

    logger.info('Slack reply sent', {
      workspaceId: ctx.workspaceId,
      channelId: input.channelId,
      ts: result.ts,
    });

    return { ts: result.ts };
  },
};
