import {
  PutCommand,
  GetCommand,
  QueryCommand,
  UpdateCommand,
  BatchWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE, stripDdbFields } from '@/lib/ddb';
import type { CalendarEventRecord } from './calendar.types';

const PK_PREFIX = 'WS#';
const SK_PREFIX = 'CAL_EVENT#';

function buildPK(workspaceId: string): string {
  return `${PK_PREFIX}${workspaceId}`;
}

function buildSK(userId: string, date: string, eventId: string): string {
  return `${SK_PREFIX}${userId}#${date}#${eventId}`;
}

async function retryUnprocessed(
  requests: Record<string, unknown[]>[],
): Promise<void> {
  for (const unprocessed of requests) {
    if (Object.keys(unprocessed).length === 0) continue;
    await ddb.send(
      new BatchWriteCommand({ RequestItems: unprocessed as Record<string, { PutRequest?: { Item: Record<string, unknown> }; DeleteRequest?: { Key: Record<string, unknown> } }[]> }),
    );
  }
}

export const calendarRepository = {
  async upsertEvent(event: CalendarEventRecord): Promise<void> {
    const date = event.start.slice(0, 10);
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: buildPK(event.workspaceId),
          SK: buildSK(event.userId, date, event.eventId),
          ...event,
        },
      }),
    );
  },

  async upsertEvents(events: CalendarEventRecord[]): Promise<void> {
    for (let i = 0; i < events.length; i += 25) {
      const batch = events.slice(i, i + 25);
      const result = await ddb.send(
        new BatchWriteCommand({
          RequestItems: {
            [TABLE]: batch.map((event) => ({
              PutRequest: {
                Item: {
                  PK: buildPK(event.workspaceId),
                  SK: buildSK(event.userId, event.start.slice(0, 10), event.eventId),
                  ...event,
                },
              },
            })),
          },
        }),
      );

      if (result.UnprocessedItems && Object.keys(result.UnprocessedItems).length > 0) {
        await retryUnprocessed([result.UnprocessedItems as Record<string, unknown[]>]);
      }
    }
  },

  async listByUserAndDate(
    workspaceId: string,
    userId: string,
    date: string,
  ): Promise<CalendarEventRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: '#status <> :cancelled AND attribute_not_exists(deletedAt)',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':pk': buildPK(workspaceId),
          ':prefix': `${SK_PREFIX}${userId}#${date}#`,
          ':cancelled': 'cancelled',
        },
        Limit: 200,
      }),
    );
    return (result.Items ?? []).map(
      (item) => stripDdbFields(item as Record<string, unknown>) as unknown as CalendarEventRecord,
    );
  },

  async getEvent(
    workspaceId: string,
    userId: string,
    date: string,
    eventId: string,
  ): Promise<CalendarEventRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: buildPK(workspaceId),
          SK: buildSK(userId, date, eventId),
        },
      }),
    );
    if (!result.Item) return null;
    return stripDdbFields(result.Item) as CalendarEventRecord;
  },

  /**
   * Find an event by eventId across all dates.
   * Uses a single Query with SK prefix filter — much more efficient than per-date lookups.
   */
  async findByEventId(
    workspaceId: string,
    userId: string,
    eventId: string,
  ): Promise<CalendarEventRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'eventId = :eid AND attribute_not_exists(deletedAt)',
        ExpressionAttributeValues: {
          ':pk': buildPK(workspaceId),
          ':prefix': `${SK_PREFIX}${userId}#`,
          ':eid': eventId,
        },
        Limit: 1,
      }),
    );
    if (!result.Items?.[0]) return null;
    return stripDdbFields(result.Items[0]) as CalendarEventRecord;
  },

  async linkDeal(
    workspaceId: string,
    userId: string,
    date: string,
    eventId: string,
    dealId: string,
    source: 'auto' | 'user',
    confidence?: number,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: buildPK(workspaceId),
          SK: buildSK(userId, date, eventId),
        },
        ConditionExpression: 'attribute_exists(PK)',
        UpdateExpression:
          'SET linkedDealId = :dealId, linkSource = :src, updatedAt = :now' +
          (confidence !== undefined ? ', aiConfidence = :conf' : ''),
        ExpressionAttributeValues: {
          ':dealId': dealId,
          ':src': source,
          ':now': now,
          ...(confidence !== undefined ? { ':conf': confidence } : {}),
        },
      }),
    );
  },

  async unlinkDeal(
    workspaceId: string,
    userId: string,
    date: string,
    eventId: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: buildPK(workspaceId),
          SK: buildSK(userId, date, eventId),
        },
        ConditionExpression: 'attribute_exists(PK)',
        UpdateExpression:
          'SET linkSource = :none, updatedAt = :now REMOVE linkedDealId, aiConfidence',
        ExpressionAttributeValues: { ':none': 'none', ':now': now },
      }),
    );
  },

  async markCancelled(
    workspaceId: string,
    userId: string,
    date: string,
    eventId: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: buildPK(workspaceId),
          SK: buildSK(userId, date, eventId),
        },
        ConditionExpression: 'attribute_exists(PK)',
        UpdateExpression: 'SET #status = :cancelled, updatedAt = :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':cancelled': 'cancelled', ':now': now },
      }),
    );
  },

  // S17.04: Find all events linked to a specific deal
  async listByDeal(
    workspaceId: string,
    dealId: string,
  ): Promise<CalendarEventRecord[]> {
    const items: CalendarEventRecord[] = [];
    let lastKey: Record<string, unknown> | undefined;

    do {
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          FilterExpression: 'linkedDealId = :dealId AND #status <> :cancelled AND attribute_not_exists(deletedAt)',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':pk': buildPK(workspaceId),
            ':prefix': SK_PREFIX,
            ':dealId': dealId,
            ':cancelled': 'cancelled',
          },
          Limit: 200,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      for (const item of result.Items ?? []) {
        items.push(stripDdbFields(item as Record<string, unknown>) as unknown as CalendarEventRecord);
      }
      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    return items.sort((a, b) => b.start.localeCompare(a.start)); // newest first
  },

  async softDeleteByUser(workspaceId: string, userId: string): Promise<void> {
    const now = new Date().toISOString();
    let lastKey: Record<string, unknown> | undefined;

    do {
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          FilterExpression: 'attribute_not_exists(deletedAt)',
          ExpressionAttributeValues: {
            ':pk': buildPK(workspaceId),
            ':prefix': `${SK_PREFIX}${userId}#`,
          },
          ProjectionExpression: 'PK, SK',
          Limit: 200,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );

      const items = result.Items ?? [];
      for (const item of items) {
        await ddb.send(
          new UpdateCommand({
            TableName: TABLE,
            Key: { PK: item.PK as string, SK: item.SK as string },
            UpdateExpression: 'SET deletedAt = :now',
            ExpressionAttributeValues: { ':now': now },
          }),
        );
      }

      lastKey = result.LastEvaluatedKey;
    } while (lastKey);
  },
};
