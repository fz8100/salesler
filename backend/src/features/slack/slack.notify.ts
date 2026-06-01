import { logger } from '@/lib/logger';
import { decrypt } from '@/lib/crypto';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { postMessage } from './slack.api';
import type { SlackCredentials } from './slack.types';

type NotifyEvent = 'deal_won' | 'deal_lost' | 'proposal_signed' | 'proposal_viewed';

interface NotifyPayload {
  workspaceId: string;
  event: NotifyEvent;
  dealName: string;
  contactName?: string;
  value?: number;
  extra?: Record<string, string>;
}

const EVENT_LABELS: Record<NotifyEvent, { emoji: string; label: string }> = {
  deal_won: { emoji: ':tada:', label: 'Deal Won' },
  deal_lost: { emoji: ':red_circle:', label: 'Deal Lost' },
  proposal_signed: { emoji: ':writing_hand:', label: 'Proposal Signed' },
  proposal_viewed: { emoji: ':eyes:', label: 'Proposal Viewed' },
};

function formatCents(cents: number): string {
  return `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
}

function buildBlocks(payload: NotifyPayload): unknown[] {
  const { emoji, label } = EVENT_LABELS[payload.event];
  const blocks: unknown[] = [
    {
      type: 'section',
      text: {
        type: 'mrkdwn',
        text: `${emoji} *${label}*: ${payload.dealName}`,
      },
    },
  ];

  const contextParts: string[] = [];
  if (payload.contactName) {
    contextParts.push(`Contact: ${payload.contactName}`);
  }
  if (payload.value !== undefined) {
    contextParts.push(`Value: ${formatCents(payload.value)}`);
  }
  if (payload.extra) {
    for (const [k, v] of Object.entries(payload.extra)) {
      contextParts.push(`${k}: ${v}`);
    }
  }

  if (contextParts.length > 0) {
    blocks.push({
      type: 'context',
      elements: contextParts.map((t) => ({
        type: 'mrkdwn',
        text: t,
      })),
    });
  }

  return blocks;
}

export async function notifySlack(payload: NotifyPayload): Promise<void> {
  const integrations = await integrationRepository.listByWorkspace(
    payload.workspaceId,
    'slack',
  );

  const active = integrations.find((i) => i.status === 'connected');
  if (!active?.encryptedCredentials) return;

  let credentials: SlackCredentials;
  try {
    credentials = JSON.parse(decrypt(active.encryptedCredentials));
  } catch {
    return;
  }

  if (!credentials.notificationChannelId) return;

  const { label } = EVENT_LABELS[payload.event];
  const text = `${label}: ${payload.dealName}`;
  const blocks = buildBlocks(payload);

  try {
    await postMessage(
      credentials.botToken,
      credentials.notificationChannelId,
      text,
      { blocks },
    );
  } catch (err) {
    logger.warn(
      'Failed to post Slack notification',
      { workspaceId: payload.workspaceId, event: payload.event },
      err,
    );
  }
}
