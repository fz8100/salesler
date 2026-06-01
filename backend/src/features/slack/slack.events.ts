import { randomUUID } from 'node:crypto';
import { logger } from '@/lib/logger';
import { decrypt } from '@/lib/crypto';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { contactRepository } from '@/features/contacts/contact.repository';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { slackRepository } from './slack.repository';
import { getUserInfo } from './slack.api';
import type { SlackCredentials } from './slack.types';

interface SlackMessageEvent {
  type: string;
  subtype?: string;
  channel: string;
  user?: string;
  bot_id?: string;
  text?: string;
  ts: string;
  thread_ts?: string;
  channel_type?: string;
}

interface SlackEventPayload {
  type: string;
  event?: SlackMessageEvent;
  team_id?: string;
  event_id?: string;
}

export async function processSlackEvent(payload: SlackEventPayload): Promise<void> {
  const event = payload.event;
  if (!event || event.type !== 'message') return;

  // Skip message subtypes (edits, deletes, bot messages, etc.)
  if (event.subtype) return;

  const teamId = payload.team_id;
  if (!teamId) return;

  // Find the integration by team ID
  const integrations = await integrationRepository.listByType('slack');
  const integration = integrations.find((i) => {
    if (!i.encryptedCredentials) return false;
    try {
      const creds: SlackCredentials = JSON.parse(decrypt(i.encryptedCredentials));
      return creds.teamId === teamId;
    } catch {
      return false;
    }
  });

  if (!integration?.encryptedCredentials) {
    logger.warn('Slack event for unknown team', { teamId });
    return;
  }

  const credentials: SlackCredentials = JSON.parse(
    decrypt(integration.encryptedCredentials),
  );

  // Skip messages from the bot itself
  if (event.bot_id || event.user === credentials.botUserId) return;

  // Check if channel is monitored
  const channels = await slackRepository.listChannels(integration.workspaceId);
  const channel = channels.find((ch) => ch.channelId === event.channel);
  if (!channel?.isMonitored) return;

  // Check for duplicate
  const existing = await slackRepository.getMessage(
    integration.workspaceId,
    event.ts,
  );
  if (existing) return;

  // Look up Slack user email and try to match contact
  let contactId: string | undefined;
  let dealId: string | undefined;
  let slackUserEmail: string | undefined;

  if (event.user) {
    try {
      const slackUser = await getUserInfo(credentials.botToken, event.user);
      slackUserEmail = slackUser.profile.email;

      if (slackUserEmail) {
        const contact = await contactRepository.findByEmail(
          integration.workspaceId,
          slackUserEmail,
        );
        if (contact) {
          contactId = contact.contactId;
          // Find most recent open deal for this contact
          const deals = await dealRepository.listByContact(
            integration.workspaceId,
            contact.contactId,
          );
          const openDeal = deals.find((d) => d.status === 'open');
          if (openDeal) {
            dealId = openDeal.dealId;
          }
        }
      }
    } catch (err) {
      logger.warn('Failed to look up Slack user', { userId: event.user }, err);
    }
  }

  // Store the message
  const now = new Date().toISOString();
  await slackRepository.putMessage({
    ts: event.ts,
    threadTs: event.thread_ts,
    channelId: event.channel,
    slackUserId: event.user ?? '',
    text: event.text ?? '',
    contactId,
    dealId,
    isProcessed: false,
    workspaceId: integration.workspaceId,
    createdAt: now,
    ttl: Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60,
  });

  // Update channel's lastMessageAt
  await slackRepository.updateChannelLastMessage(
    integration.workspaceId,
    event.channel,
    now,
  ).catch((err) => logger.warn('Failed to update channel lastMessageAt', { channelId: event.channel }, err));

  // Create activity if we matched a contact with a deal
  let activityId: string | undefined;
  if (contactId && dealId) {
    activityId = randomUUID();
    await activityRepository.create({
      activityId,
      dealId,
      workspaceId: integration.workspaceId,
      type: 'slack_received',
      title: `Slack message from ${slackUserEmail ?? 'unknown'}`,
      description: (event.text ?? '').slice(0, 500),
      metadata: {
        channelId: event.channel,
        channelName: channel.name,
        slackTs: event.ts,
        threadTs: event.thread_ts,
      },
      createdAt: now,
    });

    await slackRepository.markProcessed(
      integration.workspaceId,
      event.ts,
      activityId,
      contactId,
      dealId,
    );
  }

  // Push realtime event
  await publishRealtimeEvent(
    [`workspace:${integration.workspaceId}`],
    {
      type: REALTIME_EVENTS.SLACK_MESSAGE_RECEIVED,
      channelId: event.channel,
      channelName: channel.name,
      contactId,
      dealId,
      activityId,
      ts: event.ts,
    },
  );

  await integrationRepository.recordSuccess(
    integration.workspaceId,
    'slack',
    integration.userId,
    integration.email,
  );

  logger.info('Slack message processed', {
    workspaceId: integration.workspaceId,
    channelId: event.channel,
    hasContact: !!contactId,
    hasDeal: !!dealId,
  });
}
