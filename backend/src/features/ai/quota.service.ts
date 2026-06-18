import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import { canUseFeature, getEffectiveLimit } from '@/constants';
import { TierLimitError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import type { Tier } from '@/constants';

function getCurrentYearMonth(): string {
  const d = new Date();
  return `${String(d.getUTCFullYear())}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function getWorkspaceTier(workspaceId: string): Promise<Tier> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      ProjectionExpression: 'tier',
    }),
  );
  return ((result.Item as { tier?: Tier } | undefined)?.tier) ?? 'free';
}

async function getSeatCount(workspaceId: string): Promise<number> {
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `WS#${workspaceId}`,
        ':prefix': 'MEMBER#',
      },
      Select: 'COUNT',
    }),
  );
  return result.Count ?? 1;
}

async function getMonthlyProposalCount(workspaceId: string, yearMonth: string): Promise<number> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: `PROPOSAL_USAGE#${yearMonth}` },
      ProjectionExpression: '#count',
      ExpressionAttributeNames: { '#count': 'count' },
    }),
  );
  return (result.Item as { count?: number } | undefined)?.count ?? 0;
}

export const quotaService = {
  /**
   * Atomically check quota AND increment in a single DDB call.
   * Prevents TOCTOU race conditions where concurrent requests both pass the
   * check before either increments the counter.
   */
  async checkAndIncrementProposalQuota(workspaceId: string): Promise<void> {
    const tier = await getWorkspaceTier(workspaceId);

    if (!canUseFeature(tier, 'ai_proposal_generation')) {
      throw new TierLimitError(
        'AI proposal generation requires Solo plan or higher. Upgrade to generate proposals.',
      );
    }

    const seatCount = tier === 'team' ? await getSeatCount(workspaceId) : 1;
    const limit = getEffectiveLimit(tier, 'ai_proposals_per_month', seatCount);
    if (limit === null) return; // unlimited

    const yearMonth = getCurrentYearMonth();
    const now = new Date();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1));
    const expiresAt = Math.floor(nextMonth.getTime() / 1000);

    try {
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `WS#${workspaceId}`, SK: `PROPOSAL_USAGE#${yearMonth}` },
          UpdateExpression: 'ADD #count :inc SET expiresAt = if_not_exists(expiresAt, :exp)',
          // Atomic: only allow if count is below limit (or counter doesn't exist yet)
          ConditionExpression: 'attribute_not_exists(#count) OR #count < :limit',
          ExpressionAttributeNames: { '#count': 'count' },
          ExpressionAttributeValues: { ':inc': 1, ':exp': expiresAt, ':limit': limit },
        }),
      );
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        throw new TierLimitError(
          `You have reached your ${tier} plan limit of ${String(limit)} proposals per month. Upgrade to create more.`,
        );
      }
      throw err;
    }

    logger.info('Proposal quota check+increment passed', { workspaceId, tier, limit });
  },

  async getProposalUsage(workspaceId: string): Promise<{ used: number; limit: number | null; remaining: number | null; tier: Tier }> {
    const tier = await getWorkspaceTier(workspaceId);
    const seatCount = tier === 'team' ? await getSeatCount(workspaceId) : 1;
    const limit = getEffectiveLimit(tier, 'ai_proposals_per_month', seatCount);
    const yearMonth = getCurrentYearMonth();
    const used = await getMonthlyProposalCount(workspaceId, yearMonth);
    return {
      used,
      limit,
      remaining: limit === null ? null : Math.max(0, limit - used),
      tier,
    };
  },

  async incrementProposalCount(workspaceId: string): Promise<void> {
    const yearMonth = getCurrentYearMonth();
    const now = new Date();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1));
    const expiresAt = Math.floor(nextMonth.getTime() / 1000);

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `PROPOSAL_USAGE#${yearMonth}` },
        UpdateExpression: 'ADD #count :inc SET expiresAt = if_not_exists(expiresAt, :exp)',
        ExpressionAttributeNames: { '#count': 'count' },
        ExpressionAttributeValues: { ':inc': 1, ':exp': expiresAt },
      }),
    );
  },

  /** E-signature is available for all tiers */
  async checkESignatureAllowed(_workspaceId: string): Promise<void> {
    // Per pricing guide: e-signature (HTML5 canvas) is available in Free tier
    // No tier restriction needed
  },
};
