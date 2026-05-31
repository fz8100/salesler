import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { ActivityRecord } from './deal.types';

export const activityRepository = {
  async create(activity: ActivityRecord): Promise<void> {
    // Use reverse timestamp so newest activities come first in query
    const reverseTs = (9999999999999 - new Date(activity.createdAt).getTime()).toString().padStart(13, '0');

    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${activity.workspaceId}`,
          SK: `DEAL#${activity.dealId}#ACTIVITY#${reverseTs}#${activity.activityId}`,
          ...activity,
        },
      }),
    );
  },

  async listByDeal(
    workspaceId: string,
    dealId: string,
    opts: {
      limit?: number;
      cursor?: string;
    } = {},
  ): Promise<{ items: ActivityRecord[]; cursor?: string }> {
    const limit = opts.limit ?? 50;

    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': `DEAL#${dealId}#ACTIVITY#`,
        },
        Limit: limit,
        ...(opts.cursor
          ? { ExclusiveStartKey: JSON.parse(Buffer.from(opts.cursor, 'base64url').toString()) }
          : {}),
      }),
    );

    const items = (result.Items ?? []) as ActivityRecord[];
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },
};
