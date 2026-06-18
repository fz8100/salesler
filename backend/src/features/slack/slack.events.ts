import { randomUUID } from 'node:crypto';
import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { decrypt } from '@/lib/crypto';
import { anthropic, MODELS } from '@/lib/ai';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { contactRepository } from '@/features/contacts/contact.repository';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { stagesRepository } from '@/features/deals/stages.repository';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { recordUsage } from '@/features/ai/usage.service';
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

  // S18.02: AI classification for messages from unknown contacts
  if (!contactId && event.text && event.text.length > 20) {
    try {
      const classifyResponse = await anthropic.messages.create({
        model: MODELS.HAIKU,
        max_tokens: 200,
        system: 'You classify Slack messages as sales-relevant or not. Respond with JSON: { "isSales": boolean, "confidence": number (0-1), "reasoning": string }',
        messages: [{ role: 'user', content: `Classify this Slack message:\n\n${event.text.slice(0, 1000)}` }],
      });

      const responseText = classifyResponse.content
        .filter((b) => b.type === 'text')
        .map((b) => b.text)
        .join('');

      recordUsage({
        workspaceId: integration.workspaceId,
        feature: 'slack_classification',
        model: MODELS.HAIKU,
        usage: {
          input_tokens: classifyResponse.usage.input_tokens,
          output_tokens: classifyResponse.usage.output_tokens,
        },
      }).catch((err: unknown) => { logger.warn('Failed to record AI usage', { err }); });

      const parsed = JSON.parse(responseText);
      if (parsed.isSales && parsed.confidence >= 0.8 && slackUserEmail) {
        // Auto-create contact and deal for high-confidence sales messages
        const ctId = `ct_${ulid()}`;
        const ctNow = new Date().toISOString();
        await contactRepository.create({
          contactId: ctId,
          workspaceId: integration.workspaceId,
          type: 'person',
          email: slackUserEmail,
          firstName: '',
          lastName: '',
          displayName: slackUserEmail,
          tags: [],
          source: 'auto_slack',
          _search: slackUserEmail.toLowerCase(),
          createdAt: ctNow,
          updatedAt: ctNow,
        });
        contactId = ctId;

        const stagesRecord = await stagesRepository.get(integration.workspaceId);
        const firstStage = stagesRecord.stages.find((s) => !s.isTerminal);
        if (firstStage) {
          const newDealId = `dl_${ulid()}`;
          await dealRepository.create({
            dealId: newDealId,
            workspaceId: integration.workspaceId,
            name: `Slack lead — ${slackUserEmail}`,
            value: 0,
            stage: firstStage.id,
            stageName: firstStage.name,
            contactId: ctId,
            contactName: slackUserEmail,
            tags: [],
            source: 'auto_slack',
            sourceClassifierConfidence: parsed.confidence,
            status: 'open',
            daysInStage: 0,
            stageEnteredAt: ctNow,
            _search: slackUserEmail.toLowerCase(),
            createdAt: ctNow,
            updatedAt: ctNow,
          });
          dealId = newDealId;
          logger.info('Deal auto-created from Slack AI classification', {
            workspaceId: integration.workspaceId,
            dealId: newDealId,
            confidence: parsed.confidence,
          });
        }
      }
    } catch (err) {
      logger.warn('Slack AI classification failed', { err });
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
  ).catch((err: unknown) => { logger.warn('Failed to update channel lastMessageAt', { channelId: event.channel }, err); });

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
