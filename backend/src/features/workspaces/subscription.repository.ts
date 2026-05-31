import { PutCommand, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { SubscriptionRecord } from './workspace.types';

export const subscriptionRepository = {
  async create(subscription: SubscriptionRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${subscription.workspaceId}`,
          SK: 'SUBSCRIPTION',
          ...subscription,
        },
      }),
    );
  },

  async get(workspaceId: string): Promise<SubscriptionRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: 'SUBSCRIPTION' },
      }),
    );
    return (result.Item as SubscriptionRecord) ?? null;
  },

  async updateTier(
    workspaceId: string,
    tier: SubscriptionRecord['tier'],
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: 'SUBSCRIPTION' },
        UpdateExpression: 'SET tier = :tier, updatedAt = :now',
        ExpressionAttributeValues: {
          ':tier': tier,
          ':now': new Date().toISOString(),
        },
      }),
    );
  },
};
