import {
  ScanCommand,
  QueryCommand,
  GetCommand,
  PutCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE, stripDdbFields } from '@/lib/ddb';
import type { AuditLogEntry } from '@/features/audit/audit.types';
import type { UserRecord } from '@/features/auth/auth.types';
import type { WorkspaceRecord } from '@/features/workspaces/workspace.types';
import type { DailyAggregateRecord } from './admin.types';

/** Paginate a full-table Scan with SK filter. Returns stripped items. */
async function scanBySkPrefix<T>(
  skPrefix: string,
  pkPrefix: string,
  limit: number,
  cursor?: string,
  filters?: { expression: string; names: Record<string, string>; values: Record<string, unknown> },
): Promise<{ items: T[]; cursor?: string }> {
  let filterExpr = `SK = :sk AND begins_with(PK, :pkp)`;
  const values: Record<string, unknown> = { ':sk': 'PROFILE', ':pkp': pkPrefix };
  const names: Record<string, string> = {};

  if (skPrefix !== 'PROFILE') {
    filterExpr = `begins_with(SK, :skp) AND begins_with(PK, :pkp)`;
    values[':skp'] = skPrefix;
  }

  if (filters) {
    filterExpr += ` AND ${filters.expression}`;
    Object.assign(names, filters.names);
    Object.assign(values, filters.values);
  }

  const result = await ddb.send(
    new ScanCommand({
      TableName: TABLE,
      FilterExpression: filterExpr,
      ExpressionAttributeValues: values,
      ...(Object.keys(names).length > 0 ? { ExpressionAttributeNames: names } : {}),
      Limit: limit * 3, // over-fetch to compensate for filter
      ...(cursor
        ? { ExclusiveStartKey: JSON.parse(Buffer.from(cursor, 'base64url').toString()) }
        : {}),
    }),
  );

  const items = (result.Items ?? []).map((i) => stripDdbFields(i) as T);
  const nextCursor = result.LastEvaluatedKey
    ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
    : undefined;

  return { items: items.slice(0, limit), cursor: nextCursor };
}

export const adminRepository = {
  async listWorkspaces(
    opts: { limit: number; cursor?: string; tier?: string; status?: string; q?: string },
  ): Promise<{ items: WorkspaceRecord[]; cursor?: string }> {
    const filters: { expression: string; names: Record<string, string>; values: Record<string, unknown> } | undefined =
      opts.tier
        ? { expression: '#tier = :tier', names: { '#tier': 'tier' }, values: { ':tier': opts.tier } }
        : undefined;

    const { items, cursor } = await scanBySkPrefix<WorkspaceRecord>(
      'PROFILE', 'WS#', opts.limit, opts.cursor, filters,
    );

    let filtered = items.filter((w) => !w.deletedAt);
    if (opts.status === 'suspended') filtered = filtered.filter((w) => Boolean(w.suspendedAt));
    if (opts.status === 'active') filtered = filtered.filter((w) => !w.suspendedAt);
    if (opts.q) {
      const q = opts.q.toLowerCase();
      filtered = filtered.filter(
        (w) => w.name.toLowerCase().includes(q) || w.workspaceId.includes(q),
      );
    }
    return { items: filtered, cursor };
  },

  async listUsers(
    opts: { limit: number; cursor?: string; verified?: string; locked?: string; q?: string },
  ): Promise<{ items: UserRecord[]; cursor?: string }> {
    const { items, cursor } = await scanBySkPrefix<UserRecord>(
      'PROFILE', 'USER#', opts.limit, opts.cursor,
    );

    let filtered = items;
    if (opts.verified === 'true') filtered = filtered.filter((u) => u.emailVerified);
    if (opts.verified === 'false') filtered = filtered.filter((u) => !u.emailVerified);
    if (opts.locked === 'true') {
      const now = Math.floor(Date.now() / 1000);
      filtered = filtered.filter((u) => u.lockedUntil && u.lockedUntil > now);
    }
    if (opts.q) {
      const q = opts.q.toLowerCase();
      filtered = filtered.filter(
        (u) => u.email.toLowerCase().includes(q) || u.name.toLowerCase().includes(q) || u.userId.includes(q),
      );
    }
    return { items: filtered, cursor };
  },

  async getWorkspace(workspaceId: string): Promise<WorkspaceRecord | null> {
    const result = await ddb.send(
      new GetCommand({ TableName: TABLE, Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' } }),
    );
    return (result.Item as WorkspaceRecord) ?? null;
  },

  async getUser(userId: string): Promise<UserRecord | null> {
    const result = await ddb.send(
      new GetCommand({ TableName: TABLE, Key: { PK: `USER#${userId}`, SK: 'PROFILE' } }),
    );
    return (result.Item as UserRecord) ?? null;
  },

  async suspendWorkspace(
    workspaceId: string,
    by: string,
    reason: string,
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
        UpdateExpression: 'SET suspendedAt = :sa, suspendedBy = :sb, suspendReason = :sr, updatedAt = :now',
        ExpressionAttributeValues: {
          ':sa': new Date().toISOString(),
          ':sb': by,
          ':sr': reason,
          ':now': new Date().toISOString(),
        },
      }),
    );
  },

  async unsuspendWorkspace(workspaceId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
        UpdateExpression: 'REMOVE suspendedAt, suspendedBy, suspendReason SET updatedAt = :now',
        ExpressionAttributeValues: { ':now': new Date().toISOString() },
      }),
    );
  },

  async lockUser(userId: string): Promise<void> {
    const farFuture = Math.floor(Date.now() / 1000) + 100 * 365 * 24 * 3600;
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
        UpdateExpression: 'SET lockedUntil = :lock, updatedAt = :now',
        ExpressionAttributeValues: { ':lock': farFuture, ':now': new Date().toISOString() },
      }),
    );
  },

  async unlockUser(userId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
        UpdateExpression: 'REMOVE lockedUntil, failedLoginAttempts, failedLoginWindowStart SET updatedAt = :now',
        ExpressionAttributeValues: { ':now': new Date().toISOString() },
      }),
    );
  },

  async listGlobalAudit(
    opts: { limit: number; cursor?: string; type?: string; workspace?: string; actor?: string; from?: string; to?: string },
  ): Promise<{ items: AuditLogEntry[]; cursor?: string }> {
    if (opts.workspace) {
      // Scoped to a single workspace
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk',
          ExpressionAttributeValues: { ':pk': `WS#${opts.workspace}#AUDIT` },
          Limit: opts.limit,
          ScanIndexForward: false,
          ...(opts.cursor
            ? { ExclusiveStartKey: JSON.parse(Buffer.from(opts.cursor, 'base64url').toString()) }
            : {}),
        }),
      );
      const items = (result.Items ?? []).map((i) => stripDdbFields(i) as AuditLogEntry);
      const nextCursor = result.LastEvaluatedKey
        ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
        : undefined;
      return { items, cursor: nextCursor };
    }

    // Global scan — filter by type if given
    const filterParts = ['begins_with(PK, :prefix)'];
    const values: Record<string, unknown> = { ':prefix': 'WS#' };
    const names: Record<string, string> = {};

    if (opts.type) {
      filterParts.push('#et = :et');
      names['#et'] = 'eventType';
      values[':et'] = opts.type;
    }

    const result = await ddb.send(
      new ScanCommand({
        TableName: TABLE,
        FilterExpression: filterParts.join(' AND '),
        ExpressionAttributeValues: values,
        ...(Object.keys(names).length > 0 ? { ExpressionAttributeNames: names } : {}),
        Limit: opts.limit * 5,
        ...(opts.cursor
          ? { ExclusiveStartKey: JSON.parse(Buffer.from(opts.cursor, 'base64url').toString()) }
          : {}),
      }),
    );

    let items = (result.Items ?? [])
      .filter((i) => (i.SK as string)?.includes('#log_'))
      .map((i) => stripDdbFields(i) as AuditLogEntry);

    if (opts.actor) {
      const actor = opts.actor.toLowerCase();
      items = items.filter(
        (i) => i.userId === opts.actor || i.userEmail?.toLowerCase().includes(actor),
      );
    }
    if (opts.from) {
      const from = opts.from;
      items = items.filter((i) => i.timestamp >= from);
    }
    if (opts.to) {
      const to = opts.to;
      items = items.filter((i) => i.timestamp <= to);
    }

    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items: items.slice(0, opts.limit), cursor: nextCursor };
  },

  async getDailyAggregates(days: number): Promise<DailyAggregateRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: { ':pk': 'ADMIN_AGGREGATE', ':prefix': 'DAILY#' },
        Limit: days,
        ScanIndexForward: false,
      }),
    );
    return (result.Items ?? []) as DailyAggregateRecord[];
  },

  async putDailyAggregate(record: DailyAggregateRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: 'ADMIN_AGGREGATE',
          SK: `DAILY#${record.date}`,
          ...record,
        },
      }),
    );
  },
};
