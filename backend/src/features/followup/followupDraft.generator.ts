import { ulid } from 'ulid';
import { GetCommand, UpdateCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { anthropic, MODELS } from '@/lib/ai';
import { ddb, TABLE } from '@/lib/ddb';
import { publishEvent } from '@/lib/eventbridge';
import { logger } from '@/lib/logger';
import { recordUsage } from '@/features/ai/usage.service';
import { dealRepository } from '@/features/deals/deal.repository';
import { contactRepository } from '@/features/contacts/contact.repository';
import { emailRepository } from '@/features/email/email.repository';
import { FOLLOWUP_SYSTEM_PROMPT } from '@/features/ai/followup.prompts';
import { getBrandVoiceSystemBlock } from '@/features/workspaces/brandVoice.helper';
import type { Tier } from '@/constants';
import type { AuthContext } from '@/features/auth/auth.types';
import type { FollowupDraftEventDetail, FollowupContext } from './followup.types';
import type { DraftFollowupInput } from './followup.schemas';

export function getCurrentYearMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function getWorkspaceTierLocal(workspaceId: string): Promise<Tier> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      ProjectionExpression: 'tier',
    }),
  );
  return ((result.Item as { tier?: Tier } | undefined)?.tier) ?? 'free';
}

// ── Draft persistence ──────────────────────────────────────────────
// Stores the draft in DynamoDB so the frontend can poll for it when
// WebSocket is unavailable (local dev, connection drop, etc.).

export type DraftStatus = 'generating' | 'complete' | 'failed';

export interface StoredDraft {
  draftId: string;
  status: DraftStatus;
  draftText?: string;
  error?: string;
}

async function createDraftRecord(
  workspaceId: string,
  draftId: string,
): Promise<void> {
  const expiresAt = Math.floor(Date.now() / 1000) + 24 * 3600; // 24h TTL
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: `WS#${workspaceId}`,
        SK: `DRAFT#${draftId}`,
        draftId,
        status: 'generating' as DraftStatus,
        createdAt: new Date().toISOString(),
        expiresAt,
      },
    }),
  );
}

async function updateDraftRecord(
  workspaceId: string,
  draftId: string,
  status: DraftStatus,
  draftText?: string,
  error?: string,
): Promise<void> {
  const updates = ['SET #status = :s'];
  const names: Record<string, string> = { '#status': 'status' };
  const values: Record<string, unknown> = { ':s': status };

  if (draftText !== undefined) {
    updates.push('draftText = :t');
    values[':t'] = draftText;
  }
  if (error !== undefined) {
    updates.push('error = :e');
    values[':e'] = error;
  }

  await ddb.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: `DRAFT#${draftId}` },
      UpdateExpression: updates.join(', '),
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    }),
  );
}

export async function getDraftRecord(
  workspaceId: string,
  draftId: string,
): Promise<StoredDraft | null> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: `DRAFT#${draftId}` },
    }),
  );
  return (result.Item as StoredDraft) ?? null;
}

// ── Context building ──────────────────────────────────────────────

async function buildFollowupContext(
  workspaceId: string,
  dealId?: string,
  threadId?: string,
): Promise<FollowupContext> {
  const ctx: FollowupContext = {};

  if (dealId) {
    const deal = await dealRepository.getById(workspaceId, dealId);
    if (deal) {
      ctx.dealName = deal.name;
      ctx.dealStage = deal.stageName;
      ctx.dealValue = deal.value;
      ctx.contactName = deal.contactName;
      ctx.companyName = deal.companyName;

      // Fetch contact title/role if available
      if (deal.contactId) {
        const contact = await contactRepository.getById(workspaceId, deal.contactId);
        if (contact?.title) {
          ctx.contactTitle = contact.title;
        }
      }
    }
  }

  if (threadId) {
    const allEmails = await emailRepository.listByThread(workspaceId, threadId);
    const recentEmails = allEmails.slice(-5);
    ctx.threadMessages = recentEmails.map((e) => ({
      direction: e.direction,
      fromName: e.fromName,
      from: e.from,
      bodyText: e.bodyText,
      snippet: e.snippet,
      receivedAt: e.receivedAt,
    }));
  }

  // Fetch sample sent emails from the user to mimic writing style.
  // Uses a lightweight scan of the workspace's most recent outbound emails.
  const sentPage = await emailRepository.listSent(workspaceId, 5);
  if (sentPage.length > 0) {
    ctx.sampleUserWriting = sentPage
      .map((e) => (e.bodyText ?? e.snippet).slice(0, 300).trim())
      .filter(Boolean);
  }

  return ctx;
}

function buildUserPrompt(ctx: FollowupContext, tone: string, length: string): string {
  const lengthGuide: Record<string, string> = {
    short: '2-3 sentences',
    medium: '4-6 sentences',
    long: '7-10 sentences',
  };

  const lines: string[] = [
    `Tone: ${tone}`,
    `Length target: ${lengthGuide[length] ?? '4-6 sentences'}`,
    '',
  ];

  if (ctx.contactName) {
    let prospectLine = `Prospect: ${ctx.contactName}`;
    if (ctx.contactTitle) prospectLine += `, ${ctx.contactTitle}`;
    if (ctx.companyName) prospectLine += ` at ${ctx.companyName}`;
    lines.push(prospectLine);
  }
  if (ctx.dealName) lines.push(`Deal: ${ctx.dealName}`);
  if (ctx.dealStage) lines.push(`Current stage: ${ctx.dealStage}`);
  if (ctx.dealValue) lines.push(`Deal value: $${Math.round(ctx.dealValue / 100).toLocaleString()}`);

  if (ctx.sampleUserWriting && ctx.sampleUserWriting.length > 0) {
    lines.push('', 'Sample emails by this user (mimic their writing style):');
    for (const sample of ctx.sampleUserWriting) {
      lines.push(`---\n${sample}`);
    }
  }

  if (ctx.threadMessages && ctx.threadMessages.length > 0) {
    lines.push('', 'Email thread (oldest first):');
    for (const msg of ctx.threadMessages) {
      const sender = msg.direction === 'outbound' ? 'You' : (msg.fromName ?? msg.from);
      const body = (msg.bodyText ?? msg.snippet).slice(0, 500).trim();
      lines.push(`\n[${sender}]:\n${body}`);
    }
    lines.push('', 'Write the follow-up email reply now.');
  } else {
    // Cold outreach: no prior thread exists
    lines.push('', 'There is no prior email thread with this prospect. Write an initial cold outreach email (not a reply). Introduce the value proposition and suggest a next step.');
  }

  return lines.join('\n');
}

// ── Service methods ──────────────────────────────────────────────

export const followupDraftGenerator = {
  async requestDraft(ctx: AuthContext, input: DraftFollowupInput): Promise<string> {
    const draftId = `fd_${ulid()}`;

    // Persist draft record so the frontend can poll for it
    await createDraftRecord(ctx.workspaceId, draftId);

    const detail: FollowupDraftEventDetail = {
      draftId,
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      dealId: input.dealId,
      threadId: input.threadId,
      tone: input.tone,
      length: input.length,
    };

    await publishEvent('followup.draft_requested', detail as unknown as Record<string, unknown>);
    logger.info('Follow-up draft requested via EventBridge', { draftId, workspaceId: ctx.workspaceId });

    return draftId;
  },

  async generateDraft(
    detail: FollowupDraftEventDetail,
    onDelta?: (delta: string) => Promise<void>,
  ): Promise<string> {
    const { workspaceId, dealId, threadId, tone, length } = detail;

    const ctx = await buildFollowupContext(workspaceId, dealId, threadId);
    const userPrompt = buildUserPrompt(ctx, tone, length);

    // Build system prompt with brand voice
    const systemBlocks: { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] = [
      {
        type: 'text',
        text: FOLLOWUP_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ];
    const brandVoiceBlock = await getBrandVoiceSystemBlock(workspaceId);
    if (brandVoiceBlock) systemBlocks.push(brandVoiceBlock);

    let draftText = '';

    const stream = anthropic.messages.stream({
      model: MODELS.SONNET,
      max_tokens: 600,
      system: systemBlocks,
      messages: [{ role: 'user', content: userPrompt }],
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        draftText += event.delta.text;
        if (onDelta) {
          await onDelta(event.delta.text).catch((err: unknown) => { logger.warn('Failed to deliver streaming delta', { error: (err as Error).message }); });
        }
      }
    }

    const finalMessage = await stream.finalMessage();
    draftText = draftText.trim();

    recordUsage({
      workspaceId,
      feature: 'followup_draft',
      model: MODELS.SONNET,
      usage: {
        input_tokens: finalMessage.usage.input_tokens,
        output_tokens: finalMessage.usage.output_tokens,
        cache_creation_input_tokens: (finalMessage.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
        cache_read_input_tokens: (finalMessage.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
      },
    }).catch((err: unknown) => { logger.warn('Failed to record followup draft AI usage', { err }); });

    return draftText;
  },

  /** Mark draft as complete in DDB (called by ai-worker after generation). */
  async completeDraft(workspaceId: string, draftId: string, draftText: string): Promise<void> {
    await updateDraftRecord(workspaceId, draftId, 'complete', draftText);
  },

  /** Mark draft as failed in DDB (called by ai-worker on error). */
  async failDraft(workspaceId: string, draftId: string, error: string): Promise<void> {
    await updateDraftRecord(workspaceId, draftId, 'failed', undefined, error);
  },
};
