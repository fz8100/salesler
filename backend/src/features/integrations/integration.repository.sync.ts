import { PutCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { IntegrationType, SyncEventRecord } from './integration.types';
import { buildSK } from './integration.repository.core';

export const integrationRepository = {
  async recordSuccess(
    workspaceId: string,
    type: IntegrationType,
    userId: string,
    email: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: buildSK(type, userId, email),
        },
        UpdateExpression:
          'SET lastSuccessAt = :now, consecutiveFailures = :zero, #status = :ok, updatedAt = :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':now': now,
          ':zero': 0,
          ':ok': 'connected',
        },
      }),
    );
  },

  async recordFailure(
    workspaceId: string,
    type: IntegrationType,
    userId: string,
    email: string,
    errorMessage: string,
  ): Promise<number> {
    const now = new Date().toISOString();
    const result = await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: buildSK(type, userId, email),
        },
        UpdateExpression:
          'ADD consecutiveFailures :one SET lastFailureAt = :now, lastError = :err, updatedAt = :now',
        ExpressionAttributeValues: {
          ':one': 1,
          ':now': now,
          ':err': errorMessage.slice(0, 500),
        },
        ReturnValues: 'ALL_NEW',
      }),
    );

    return (result.Attributes?.consecutiveFailures as number) ?? 1;
  },

  async markError(
    workspaceId: string,
    type: IntegrationType,
    userId: string,
    email: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: buildSK(type, userId, email),
        },
        UpdateExpression:
          'SET #status = :err, updatedAt = :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':err': 'error',
          ':now': now,
        },
      }),
    );
  },

  async markDisconnected(
    workspaceId: string,
    type: IntegrationType,
    userId: string,
    email: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: buildSK(type, userId, email),
        },
        UpdateExpression:
          'SET #status = :disc, disconnectedAt = :now, updatedAt = :now REMOVE encryptedCredentials, GSI6PK, GSI6SK',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':disc': 'disconnected',
          ':now': now,
        },
      }),
    );
  },

  async updateConfig(
    workspaceId: string,
    type: IntegrationType,
    userId: string,
    email: string,
    config: { syncFrequencySeconds?: number; initialSyncDays?: number },
  ): Promise<void> {
    const now = new Date().toISOString();
    const setParts: string[] = ['updatedAt = :now'];
    const values: Record<string, unknown> = { ':now': now };

    if (config.syncFrequencySeconds !== undefined) {
      setParts.push('syncFrequencySeconds = :freq');
      values[':freq'] = config.syncFrequencySeconds;
    }

    if (config.initialSyncDays !== undefined) {
      setParts.push('initialSyncDays = :initDays');
      values[':initDays'] = config.initialSyncDays;
    }

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: buildSK(type, userId, email),
        },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeValues: values,
      }),
    );
  },

  // ─── SyncEvent Records ───

  async createSyncEvent(event: SyncEventRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${event.workspaceId}`,
          SK: `SYNC_EVENT#${event.integrationEmail}#${event.syncId}`,
          ...event,
          expiresAt: Math.floor(Date.now() / 1000) + 90 * 24 * 3600, // 90-day TTL
        },
      }),
    );
  },

  async updateSyncEvent(
    workspaceId: string,
    integrationEmail: string,
    syncId: string,
    updates: Partial<Pick<SyncEventRecord, 'status' | 'emailsFetched' | 'emailsIngested' | 'durationMs' | 'error' | 'completedAt'>>,
  ): Promise<void> {
    const entries = Object.entries(updates).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return;

    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const setParts: string[] = [];

    for (const [key, value] of entries) {
      names[`#${key}`] = key;
      values[`:${key}`] = value;
      setParts.push(`#${key} = :${key}`);
    }

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `SYNC_EVENT#${integrationEmail}#${syncId}`,
        },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  },

  async listSyncEvents(
    workspaceId: string,
    integrationEmail: string,
    limit = 20,
  ): Promise<SyncEventRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': `SYNC_EVENT#${integrationEmail}#`,
        },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );
    return (result.Items ?? []) as SyncEventRecord[];
  },
};
