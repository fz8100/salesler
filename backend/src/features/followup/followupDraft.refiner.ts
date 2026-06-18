import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { anthropic, MODELS } from '@/lib/ai';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { TierLimitError } from '@/lib/errors';
import { canUseFeature, getEffectiveLimit } from '@/constants';
import { recordUsage } from '@/features/ai/usage.service';
import { FOLLOWUP_REFINE_SYSTEM_PROMPT } from '@/features/ai/followup.prompts';
import { getBrandVoiceSystemBlock } from '@/features/workspaces/brandVoice.helper';
import type { AuthContext } from '@/features/auth/auth.types';
import type { RefineFollowupInput } from './followup.schemas';
import { getCurrentYearMonth, getWorkspaceTierLocal, getDraftRecord, type StoredDraft } from './followupDraft.generator';

export const followupDraftRefiner = {
  async checkAndIncrementQuota(workspaceId: string): Promise<void> {
    const tier = await getWorkspaceTierLocal(workspaceId);

    if (!canUseFeature(tier, 'ai_follow_up_drafts')) {
      throw new TierLimitError(
        'AI follow-up drafts require Solo plan or higher.',
      );
    }

    // Solo and Team have unlimited follow-up drafts per the pricing guide
    const limit = getEffectiveLimit(tier, 'ai_followup_drafts');
    if (limit === null) return; // unlimited

    const yearMonth = getCurrentYearMonth();
    const now = new Date();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1));
    const expiresAt = Math.floor(nextMonth.getTime() / 1000);

    // Atomic check-and-increment: ConditionExpression prevents exceeding the limit
    // even under concurrent requests.
    await ddb
      .send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `WS#${workspaceId}`, SK: `FOLLOWUP_USAGE#${yearMonth}` },
          UpdateExpression: 'ADD #count :inc SET expiresAt = if_not_exists(expiresAt, :exp)',
          ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
          ExpressionAttributeNames: { '#count': 'count' },
          ExpressionAttributeValues: { ':inc': 1, ':limit': limit, ':exp': expiresAt },
        }),
      )
      .catch((err: unknown) => {
        if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
          throw new TierLimitError(
            `You have reached your ${tier} plan limit of ${String(limit)} AI follow-up drafts per month. Upgrade to create more.`,
          );
        }
        throw err;
      });

    logger.info('Followup quota incremented', { workspaceId, tier, limit });
  },

  /** Fetch the stored draft status/text for polling. */
  async getDraft(workspaceId: string, draftId: string): Promise<StoredDraft | null> {
    return getDraftRecord(workspaceId, draftId);
  },

  async refineDraft(ctx: AuthContext, input: RefineFollowupInput): Promise<string> {
    const actionInstructions: Record<typeof input.action, string> = {
      shorter: 'Make this email significantly shorter. Keep only the essential point and next step.',
      longer: 'Expand this email with additional relevant context and detail.',
      formal: 'Rewrite this in a more professional, formal tone.',
      casual: 'Rewrite this in a shorter, more casual and conversational tone.',
      address_objection: `Revise the email to directly address this concern: "${input.objectionText ?? 'general concern'}"`,
      regenerate: 'Rewrite this as a fresh, improved version covering the same core message.',
    };

    const instruction = actionInstructions[input.action];
    const userPrompt = ['CURRENT DRAFT:', input.currentDraft, '', 'INSTRUCTION:', instruction].join('\n');

    const refineSystemBlocks: { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] = [
      {
        type: 'text',
        text: FOLLOWUP_REFINE_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ];
    const refineVoiceBlock = await getBrandVoiceSystemBlock(ctx.workspaceId);
    if (refineVoiceBlock) refineSystemBlocks.push(refineVoiceBlock);

    const response = await anthropic.messages.create({
      model: MODELS.SONNET,
      max_tokens: 600,
      system: refineSystemBlocks,
      messages: [{ role: 'user', content: userPrompt }],
    });

    const firstBlock = response.content[0];
    if (!firstBlock || firstBlock.type !== 'text') {
      throw new Error('No text content in followup refinement response');
    }

    const refined = firstBlock.text.trim();

    recordUsage({
      workspaceId: ctx.workspaceId,
      feature: 'followup_refine',
      model: MODELS.SONNET,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
        cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
      },
    }).catch((err: unknown) => { logger.warn('Failed to record followup refine AI usage', { err }); });

    return refined;
  },
};
