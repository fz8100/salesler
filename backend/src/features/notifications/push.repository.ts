import { createHash } from 'node:crypto';
import {
  PutCommand,
  QueryCommand,
  DeleteCommand,
  BatchWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { PushSubscriptionRecord } from './notification.types';

const TWENTY_FIVE_HOURS_S = 25 * 60 * 60;

export const pushRepository = {
  // ── Push Subscriptions ─────────────────────────────

  async put(sub: PushSubscriptionRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `USER#${sub.userId}`,
          SK: `PUSH_SUB#${sub.endpointHash}`,
          ...sub,
        },
      }),
    );
  },

  async list(userId: string): Promise<PushSubscriptionRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'PUSH_SUB#',
        },
      }),
    );
    return (result.Items ?? []) as PushSubscriptionRecord[];
  },

  async delete(userId: string, endpointHash: string): Promise<void> {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: {
          PK: `USER#${userId}`,
          SK: `PUSH_SUB#${endpointHash}`,
        },
      }),
    );
  },

  hashEndpoint(endpoint: string): string {
    return createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
  },

  // ── Digest Queue ───────────────────────────────────

  async enqueueDigest(
    userId: string,
    workspaceId: string,
    notifRef: Record<string, unknown>,
  ): Promise<void> {
    const ts = new Date().toISOString();
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `DIGEST#${userId}#${workspaceId}`,
          SK: ts,
          notifRef,
          ttl: Math.floor(Date.now() / 1000) + TWENTY_FIVE_HOURS_S,
        },
      }),
    );
  },

  async drainDigest(
    userId: string,
    workspaceId: string,
  ): Promise<Record<string, unknown>[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: {
          ':pk': `DIGEST#${userId}#${workspaceId}`,
        },
      }),
    );

    const items = result.Items ?? [];
    if (items.length === 0) return [];

    const batches: typeof items[] = [];
    for (let i = 0; i < items.length; i += 25) {
      batches.push(items.slice(i, i + 25));
    }
    for (const batch of batches) {
      await ddb.send(
        new BatchWriteCommand({
          RequestItems: {
            [TABLE]: batch.map((item) => ({
              DeleteRequest: {
                Key: { PK: item.PK as string, SK: item.SK as string },
              },
            })),
          },
        }),
      );
    }

    return items.map((i) => i.notifRef as Record<string, unknown>);
  },
};
