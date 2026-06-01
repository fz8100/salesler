import {
  PutCommand,
  QueryCommand,
  UpdateCommand,
  GetCommand,
} from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type {
  NotificationRecord,
  NotificationPreferencesRecord,
} from './notification.types';

const NINETY_DAYS_S = 90 * 24 * 60 * 60;

export const notificationRepository = {
  // ── Notifications ──────────────────────────────────

  async create(notif: NotificationRecord): Promise<void> {
    // Reverse timestamp for newest-first sort
    const reverseTs = (9999999999999 - new Date(notif.createdAt).getTime())
      .toString()
      .padStart(13, '0');

    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `USER#${notif.userId}`,
          SK: `NOTIF#${reverseTs}#${notif.notificationId}`,
          ...notif,
          ttl: Math.floor(Date.now() / 1000) + NINETY_DAYS_S,
        },
      }),
    );
  },

  async list(
    userId: string,
    opts: { unread?: boolean; limit?: number; cursor?: string },
  ): Promise<{ items: NotificationRecord[]; nextCursor: string | null }> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'NOTIF#',
          ...(opts.unread ? { ':false': false } : {}),
        },
        ...(opts.unread
          ? {
              FilterExpression: '#read = :false',
              ExpressionAttributeNames: { '#read': 'read' },
            }
          : {}),
        Limit: opts.limit ?? 20,
        ExclusiveStartKey: opts.cursor
          ? JSON.parse(Buffer.from(opts.cursor, 'base64url').toString())
          : undefined,
        ScanIndexForward: false,
      }),
    );

    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : null;

    return {
      items: (result.Items ?? []) as NotificationRecord[],
      nextCursor,
    };
  },

  async getUnreadCount(userId: string): Promise<number> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: '#read = :false',
        ExpressionAttributeNames: { '#read': 'read' },
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'NOTIF#',
          ':false': false,
        },
        Select: 'COUNT',
      }),
    );
    return result.Count ?? 0;
  },

  async markRead(userId: string, notificationId: string): Promise<void> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'notificationId = :nid',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'NOTIF#',
          ':nid': notificationId,
        },
        Limit: 1,
      }),
    );

    const item = result.Items?.[0];
    if (!item) return;

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: item.PK as string, SK: item.SK as string },
        UpdateExpression: 'SET #read = :true, readAt = :now',
        ExpressionAttributeNames: { '#read': 'read' },
        ExpressionAttributeValues: {
          ':true': true,
          ':now': new Date().toISOString(),
        },
      }),
    );
  },

  async markAllRead(userId: string, workspaceId: string): Promise<number> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: '#read = :false AND workspaceId = :ws',
        ExpressionAttributeNames: { '#read': 'read' },
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'NOTIF#',
          ':false': false,
          ':ws': workspaceId,
        },
      }),
    );

    const items = result.Items ?? [];
    const now = new Date().toISOString();

    for (const item of items) {
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { PK: item.PK as string, SK: item.SK as string },
          UpdateExpression: 'SET #read = :true, readAt = :now',
          ExpressionAttributeNames: { '#read': 'read' },
          ExpressionAttributeValues: { ':true': true, ':now': now },
        }),
      );
    }

    return items.length;
  },

  async findByIdempotencyKey(
    userId: string,
    key: string,
  ): Promise<NotificationRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'idempotencyKey = :key',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'NOTIF#',
          ':key': key,
        },
        Limit: 1,
      }),
    );
    return (result.Items?.[0] as NotificationRecord) ?? null;
  },

  // ── Preferences ────────────────────────────────────

  async getPreferences(
    userId: string,
    workspaceId: string,
  ): Promise<NotificationPreferencesRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: `USER#${userId}`,
          SK: `NOTIF_PREFS#${workspaceId}`,
        },
      }),
    );
    return (result.Item as NotificationPreferencesRecord) ?? null;
  },

  async upsertPreferences(prefs: NotificationPreferencesRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `USER#${prefs.userId}`,
          SK: `NOTIF_PREFS#${prefs.workspaceId}`,
          ...prefs,
        },
      }),
    );
  },
};
