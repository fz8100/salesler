import { logger } from '@/lib/logger';
import { ddb, TABLE } from '@/lib/ddb';
import { PRICING } from '@/lib/ai';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';

export async function recordUsage(opts: {
  workspaceId: string;
  feature: string;
  model: keyof typeof PRICING;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number;
    cache_read_input_tokens?: number;
  };
}): Promise<void> {
  const pricing = PRICING[opts.model];
  const costCents =
    (opts.usage.input_tokens * pricing.input) / 1_000_000 +
    (opts.usage.output_tokens * pricing.output) / 1_000_000 +
    ((opts.usage.cache_creation_input_tokens ?? 0) * pricing.cacheWrite) / 1_000_000 +
    ((opts.usage.cache_read_input_tokens ?? 0) * pricing.cacheRead) / 1_000_000;

  const yearMonth = new Date().toISOString().slice(0, 7); // YYYY-MM

  await ddb.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: { PK: `WS#${opts.workspaceId}`, SK: `AI_COST#${yearMonth}` },
      UpdateExpression:
        'ADD totalCostCents :c, totalInputTokens :i, totalOutputTokens :o, totalCacheReadTokens :cr',
      ExpressionAttributeValues: {
        ':c': Math.ceil(costCents),
        ':i': opts.usage.input_tokens,
        ':o': opts.usage.output_tokens,
        ':cr': opts.usage.cache_read_input_tokens ?? 0,
      },
    }),
  );

  logger.info('AI call recorded', {
    feature: opts.feature,
    model: opts.model,
    workspaceId: opts.workspaceId,
    inputTokens: opts.usage.input_tokens,
    outputTokens: opts.usage.output_tokens,
    cacheReadTokens: opts.usage.cache_read_input_tokens,
    costCents: Math.ceil(costCents),
  });
}
