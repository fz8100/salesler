import { randomBytes, createHash } from 'node:crypto';
import { PutCommand, GetCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';
import { encrypt, decrypt } from '@/lib/crypto';
import { env } from '@/lib/env';
import {
  NotFoundError,
  ValidationError,
  AuthorizationError,
  TierLimitError,
} from '@/lib/errors';
import { getEffectiveLimit } from '@/constants';
import type { Tier } from '@/constants';
import { ddb, TABLE } from '@/lib/ddb';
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

// Slack is available for all tiers (Free: 1 channel, Solo: 5, Team: unlimited).
// Channel count limits are enforced at the channel-enable level.
// Removed: requireTier gate that blocked Free tier entirely.

export const slackService = {
  async getAuthUrl(ctx: AuthContext): Promise<string> {
    requireOwner(ctx);

    if (!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET) {
      throw new ValidationError('Slack integration is not configured');
    }

    // Generate PKCE code_verifier + code_challenge (stored for future use if Slack adds PKCE support)
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    // Generate cryptographically random state nonce for CSRF protection
    const state = randomBytes(32).toString('hex');
    const expiresAt = Date.now() + STATE_EXPIRY_MS;

    // Store state in DDB with TTL for server-side validation
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `OAUTH_STATE#${state}`,
          SK: `OAUTH_STATE#${state}`,
          workspaceId: ctx.workspaceId,
          userId: ctx.userId,
          codeVerifier,
          codeChallenge,
          expiresAt,
          ttl: Math.floor(expiresAt / 1000),
        },
      }),
    );

    return buildOAuthUrl(state);
  },

  async handleCallback(
    code: string,
    stateParam: string,
  ): Promise<{ redirectTo: string }> {
    // Look up the state nonce from DDB
    const stateKey = `OAUTH_STATE#${stateParam}`;
    const { Item: stateRecord } = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: stateKey, SK: stateKey },
      }),
    );

    if (!stateRecord) {
      throw new ValidationError('Invalid or tampered OAuth state');
    }

    // Delete the state nonce immediately (single-use)
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { PK: stateKey, SK: stateKey },
      }),
    );

    // Verify expiry
    if (Date.now() > stateRecord.expiresAt) {
      throw new ValidationError('OAuth state expired — please try again');
    }

    const state = {
      workspaceId: stateRecord.workspaceId as string,
      userId: stateRecord.userId as string,
    };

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
