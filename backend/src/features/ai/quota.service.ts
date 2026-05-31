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
  async checkProposalQuota(workspaceId: string): Promise<void> {
    const tier = await getWorkspaceTier(workspaceId);
    const limit = TIER_LIMITS[tier].proposals;
    if (limit === Infinity) return; // team tier — unlimited

    const yearMonth = getCurrentYearMonth();
    const count = await getMonthlyProposalCount(workspaceId, yearMonth);

    if (count >= limit) {
      throw new TierLimitError(
        `You have reached your ${tier} plan limit of ${limit} proposals per month. Upgrade to create more.`,
      );
    }

    logger.info('Proposal quota check passed', { workspaceId, tier, count, limit });
  },

  async incrementProposalCount(workspaceId: string): Promise<void> {
    const yearMonth = getCurrentYearMonth();
    // TTL: start of the month after next (so count record survives the full month + buffer)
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
