import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from './ddb';
import { env } from './env';
import { RateLimitError } from './errors';

/**
 * DDB-based fixed window rate limiter.
 * Throws RateLimitError if the key has exceeded max within windowSec seconds.
 *
 * Uses a single atomic UpdateCommand with a ConditionExpression to prevent
 * race conditions between check and increment. Stale counters (expired TTL
 * not yet cleaned up by DynamoDB) are handled via conditional delete + retry.
 */
export async function checkRateLimit(
  key: string,
  max: number,
  windowSec: number,
): Promise<void> {
  // Skip rate limiting in local dev to avoid friction during testing.
  if (env.STAGE === 'dev') return;

  const now = Math.floor(Date.now() / 1000);

  try {
    const result = await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `RATELIMIT#${key}`, SK: 'COUNTER' },
        UpdateExpression: 'ADD #count :one SET expiresAt = if_not_exists(expiresAt, :exp)',
        // Atomic: only increment if the counter doesn't exist yet OR is still within the window
        ConditionExpression: 'attribute_not_exists(expiresAt) OR expiresAt >= :now',
        ExpressionAttributeNames: { '#count': 'count' },
        ExpressionAttributeValues: {
          ':one': 1,
          ':exp': now + windowSec,
          ':now': now,
        },
        ReturnValues: 'ALL_NEW',
      }),
    );

    const count = Number(result.Attributes?.count ?? 0);

    // Off-by-one fix: allow exactly `max` requests (count starts at 1 after first ADD)
    if (count > max) {
      throw new RateLimitError(`Rate limit exceeded: ${String(count)}/${String(max)} per ${String(windowSec)}s`);
    }
  } catch (err) {
    if (err instanceof ConditionalCheckFailedException) {
      // Stale counter — DynamoDB TTL deletion can lag by hours. Delete the
      // expired item and let this request through.
      await ddb.send(
        new DeleteCommand({
          TableName: TABLE,
          Key: { PK: `RATELIMIT#${key}`, SK: 'COUNTER' },
          ConditionExpression: 'expiresAt < :now',
          ExpressionAttributeValues: { ':now': now },
        }),
      ).catch(() => {
        // Another request may have already cleaned it up — safe to ignore
      });
      return;
    }
    throw err;
  }
}
