import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from './ddb';
import { RateLimitError } from './errors';

/**
 * DDB-based sliding window rate limiter.
 * Throws RateLimitError if the key has exceeded max within windowSec seconds.
 */
export async function checkRateLimit(
  key: string,
  max: number,
  windowSec: number,
): Promise<void> {
  const result = await ddb.send(
    new UpdateCommand({
      TableName: TABLE,
      Key: { PK: `RATELIMIT#${key}`, SK: 'COUNTER' },
      UpdateExpression: 'ADD #count :one SET expiresAt = if_not_exists(expiresAt, :exp)',
      ExpressionAttributeNames: { '#count': 'count' },
      ExpressionAttributeValues: {
        ':one': 1,
        ':exp': Math.floor(Date.now() / 1000) + windowSec,
      },
      ReturnValues: 'ALL_NEW',
    }),
  );

  const count = Number(result.Attributes?.count ?? 0);
  if (count > max) {
    throw new RateLimitError(`Rate limit exceeded: ${count}/${max} per ${windowSec}s`);
  }
}
