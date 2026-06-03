import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE, stripDdbFields } from '@/lib/ddb';
import { reverseTs } from '@/lib/timestamps';
import type { AuditLogEntry } from './audit.types';

export const auditRepository = {
  async create(entry: AuditLogEntry): Promise<void> {
    const ts = reverseTs(new Date(entry.timestamp).getTime());
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${entry.workspaceId}#AUDIT`,
          SK: `${ts}#${entry.auditLogId}`,
          ...entry,
        },
      }),
    );
  },

  async list(
    workspaceId: string,
    opts: {
      limit?: number;
      cursor?: string;
      userId?: string;
      eventType?: string;
      entityType?: string;
      entityId?: string;
    } = {},
  ): Promise<{ items: AuditLogEntry[]; cursor?: string }> {
    const limit = opts.limit ?? 50;
    const filterParts: string[] = [];
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = { ':pk': `WS#${workspaceId}#AUDIT` };

    if (opts.userId) {
      filterParts.push('#uid = :uid');
      names['#uid'] = 'userId';
      values[':uid'] = opts.userId;
    }
    if (opts.eventType) {
      filterParts.push('#et = :et');
      names['#et'] = 'eventType';
      values[':et'] = opts.eventType;
    }
    if (opts.entityType) {
      filterParts.push('#ent = :ent');
      names['#ent'] = 'entityType';
      values[':ent'] = opts.entityType;
    }
    if (opts.entityId) {
      filterParts.push('#eid = :eid');
      names['#eid'] = 'entityId';
      values[':eid'] = opts.entityId;
    }

    const hasFilter = filterParts.length > 0;

    if (hasFilter) {
      // FilterExpression + Limit: paginate to get accurate count (M-31)
      const params = {
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk',
        FilterExpression: filterParts.join(' AND '),
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ScanIndexForward: false,
      };

      const accumulated: AuditLogEntry[] = [];
      let exclusiveStartKey: Record<string, unknown> | undefined = opts.cursor
        ? JSON.parse(Buffer.from(opts.cursor, 'base64url').toString())
        : undefined;

      while (accumulated.length < limit) {
        const result = await ddb.send(
          new QueryCommand({
            ...params,
            Limit: 200,
            ExclusiveStartKey: exclusiveStartKey,
          }),
        );
        accumulated.push(
          ...((result.Items ?? []).map((item) => stripDdbFields(item) as AuditLogEntry)),
        );
        exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
        if (!exclusiveStartKey) break;
      }

      const items = accumulated.slice(0, limit);
      const nextCursor = exclusiveStartKey
        ? Buffer.from(JSON.stringify(exclusiveStartKey)).toString('base64url')
        : undefined;

      return { items, cursor: nextCursor };
    }

    // No FilterExpression — single query is sufficient
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: values,
        Limit: limit,
        ScanIndexForward: false,
        ...(opts.cursor
          ? { ExclusiveStartKey: JSON.parse(Buffer.from(opts.cursor, 'base64url').toString()) }
          : {}),
      }),
    );

    const items = (result.Items ?? []).map((item) => stripDdbFields(item) as AuditLogEntry);
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },

  async listByUser(
    userId: string,
    opts: { limit?: number; cursor?: string } = {},
  ): Promise<{ items: AuditLogEntry[]; cursor?: string }> {
    const limit = opts.limit ?? 30;

    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk',
        ExpressionAttributeValues: { ':pk': `USER#${userId}#ACTIVITY` },
        Limit: limit,
        ScanIndexForward: false,
        ...(opts.cursor
          ? { ExclusiveStartKey: JSON.parse(Buffer.from(opts.cursor, 'base64url').toString()) }
          : {}),
      }),
    );

    const items = (result.Items ?? []).map((item) => stripDdbFields(item) as AuditLogEntry);
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },

  async createUserActivity(userId: string, entry: AuditLogEntry): Promise<void> {
    const ts = reverseTs(new Date(entry.timestamp).getTime());
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `USER#${userId}#ACTIVITY`,
          SK: ts,
          ...entry,
          expiresAt: Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60,
        },
      }),
    );
  },
};
