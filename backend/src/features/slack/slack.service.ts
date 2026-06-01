import { logger } from '@/lib/logger';
import { encrypt, decrypt } from '@/lib/crypto';
import { env } from '@/lib/env';
import {
  NotFoundError,
  ValidationError,
  TierLimitError,
  AuthorizationError,
} from '@/lib/errors';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { slackRepository } from './slack.repository';
import {
  buildOAuthUrl,
  exchangeOAuthCode,
  listConversations,
  postMessage,
  mapChannelType,
  isSlackConnect,
} from './slack.api';
import type { AuthContext } from '@/features/auth/auth.types';
import type { IntegrationRecord } from '@/features/integrations/integration.types';
import type {
  SlackCredentials,
  SlackChannelRecord,
  SlackStatusResponse,
} from './slack.types';
import type {
  ChannelUpdateInput,
  SlackReplyInput,
  NotificationConfigInput,
} from './slack.schemas';

const STATE_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

function requireOwner(ctx: AuthContext): void {
  if (ctx.role !== 'owner') {
    throw new AuthorizationError('Only workspace owners can manage Slack integration');
  }
}

function requireTier(ctx: AuthContext): void {
  if (ctx.tier === 'free') {
    throw new TierLimitError('Slack integration requires Solo plan or higher');
  }
}

export const slackService = {
  getAuthUrl(ctx: AuthContext): string {
    requireOwner(ctx);
    requireTier(ctx);

    if (!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET) {
      throw new ValidationError('Slack integration is not configured');
    }

    const state = encrypt(
      JSON.stringify({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        ts: Date.now(),
      }),
    );

    return buildOAuthUrl(state);
  },

  async handleCallback(
    code: string,
    encryptedState: string,
  ): Promise<{ redirectTo: string }> {
    let state: { workspaceId: string; userId: string; ts: number };

    try {
      state = JSON.parse(decrypt(encryptedState));
    } catch {
      throw new ValidationError('Invalid or tampered OAuth state');
    }

    if (Date.now() - state.ts > STATE_EXPIRY_MS) {
      throw new ValidationError('OAuth state expired — please try again');
    }

    const oauthResponse = await exchangeOAuthCode(code);

    const credentials: SlackCredentials = {
      botToken: oauthResponse.access_token,
      userToken: oauthResponse.authed_user?.access_token,
      botUserId: oauthResponse.bot_user_id,
      teamId: oauthResponse.team.id,
      teamName: oauthResponse.team.name,
      scopes: oauthResponse.scope.split(','),
    };

    const now = new Date().toISOString();
    const integration: IntegrationRecord = {
      workspaceId: state.workspaceId,
      type: 'slack',
      userId: state.userId,
      email: `${oauthResponse.team.id}@slack`,
      status: 'connected',
      encryptedCredentials: encrypt(JSON.stringify(credentials)),
      consecutiveFailures: 0,
      connectedAt: now,
      connectedBy: state.userId,
      createdAt: now,
      updatedAt: now,
    };

    await integrationRepository.upsert(integration);

    // Fetch and store channels
    try {
      const slackChannels = await listConversations(credentials.botToken);
      const channelRecords: SlackChannelRecord[] = slackChannels.map((ch) => ({
        channelId: ch.id,
        workspaceId: state.workspaceId,
        integrationUserId: state.userId,
        name: ch.name || ch.id,
        type: mapChannelType(ch),
        isSlackConnect: isSlackConnect(ch),
        isMonitored: isSlackConnect(ch), // Auto-monitor Slack Connect channels
        createdAt: now,
        updatedAt: now,
      }));

      if (channelRecords.length > 0) {
        await slackRepository.upsertChannelsBatch(channelRecords);
      }
    } catch (err) {
      logger.warn('Failed to fetch Slack channels on connect', {
        workspaceId: state.workspaceId,
      }, err);
    }

    logger.info('Slack workspace connected', {
      workspaceId: state.workspaceId,
      userId: state.userId,
      teamId: oauthResponse.team.id,
      teamName: oauthResponse.team.name,
    });

    return { redirectTo: `${env.APP_URL}/settings/integrations` };
  },

  async getStatus(ctx: AuthContext): Promise<SlackStatusResponse> {
    const integrations = await integrationRepository.listByWorkspace(
      ctx.workspaceId,
      'slack',
    );

    const active = integrations.find(
      (i) => i.status === 'connected' || i.status === 'error',
    );

    if (!active) {
      return { connected: false };
    }

    let teamName: string | undefined;
    let notificationChannelId: string | undefined;
    if (active.encryptedCredentials) {
      try {
        const creds: SlackCredentials = JSON.parse(
          decrypt(active.encryptedCredentials),
        );
        teamName = creds.teamName;
        notificationChannelId = creds.notificationChannelId;
      } catch {
        // Credentials corrupted
      }
    }

    const channels = await slackRepository.listChannels(ctx.workspaceId);
    const monitored = channels.filter((ch) => ch.isMonitored).length;

    return {
      connected: active.status === 'connected',
      teamName,
      status: active.status,
      channelsMonitored: monitored,
      notificationChannelId,
      lastSuccessAt: active.lastSuccessAt,
      lastError: active.lastError,
    };
  },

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

  async disconnect(ctx: AuthContext): Promise<void> {
    requireOwner(ctx);
    const integration = await findActiveIntegration(ctx.workspaceId);

    await integrationRepository.markDisconnected(
      ctx.workspaceId,
      'slack',
      integration.userId,
      integration.email,
    );

    // Clean up channel records
    await slackRepository.deleteChannels(ctx.workspaceId);

    logger.info('Slack workspace disconnected', {
      workspaceId: ctx.workspaceId,
    });
  },

  async reply(ctx: AuthContext, input: SlackReplyInput): Promise<{ ts: string }> {
    requireTier(ctx);
    const integration = await findActiveIntegration(ctx.workspaceId);
    const credentials: SlackCredentials = JSON.parse(
      decrypt(integration.encryptedCredentials!),
    );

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

async function findActiveIntegration(workspaceId: string): Promise<IntegrationRecord> {
  const integrations = await integrationRepository.listByWorkspace(
    workspaceId,
    'slack',
  );

  const active = integrations.find(
    (i) => i.status === 'connected' || i.status === 'error',
  );

  if (!active?.encryptedCredentials) {
    throw new NotFoundError('No active Slack integration found');
  }

  return active;
}
