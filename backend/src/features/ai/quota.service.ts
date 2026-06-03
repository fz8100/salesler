import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import { TIER_LIMITS } from '@/constants';
import { TierLimitError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import type { Tier } from '@/constants';

function getCurrentYearMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

async function getWorkspaceTier(workspaceId: string): Promise<Tier> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'WORKSPACE' },
      ProjectionExpression: 'tier',
    }),
  );
  return ((result.Item as { tier?: Tier } | undefined)?.tier) ?? 'free';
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
    const limit = TIER_LIMITS[tier].proposals;
    if (limit === Infinity) return; // team tier — unlimited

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
          `You have reached your ${tier} plan limit of ${limit} proposals per month. Upgrade to create more.`,
        );
      }
      throw err;
    }

    logger.info('Proposal quota check+increment passed', { workspaceId, tier, limit });
  },

  /** @deprecated Use checkAndIncrementProposalQuota for atomic check+increment */
  async checkProposalQuota(workspaceId: string): Promise<void> {
    const tier = await getWorkspaceTier(workspaceId);
    const limit = TIER_LIMITS[tier].proposals;
    if (limit === Infinity) return;

    const yearMonth = getCurrentYearMonth();
    const count = await getMonthlyProposalCount(workspaceId, yearMonth);

    if (count >= limit) {
      throw new TierLimitError(
        `You have reached your ${tier} plan limit of ${limit} proposals per month. Upgrade to create more.`,
      );
    }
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

  async getProposalUsage(workspaceId: string): Promise<{ count: number; limit: number; tier: Tier }> {
    const tier = await getWorkspaceTier(workspaceId);
    const rawLimit = TIER_LIMITS[tier].proposals;
    const limit = rawLimit === Infinity ? -1 : rawLimit;
    const yearMonth = getCurrentYearMonth();
    const count = await getMonthlyProposalCount(workspaceId, yearMonth);
    return { count, limit, tier };
  },

  async checkESignatureAllowed(workspaceId: string): Promise<void> {
    const tier = await getWorkspaceTier(workspaceId);
    if (tier === 'free') {
      throw new TierLimitError('E-signature requires Solo plan or higher. Upgrade to enable e-signing.');
    }
  },
};
