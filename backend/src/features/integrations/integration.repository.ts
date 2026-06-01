import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { IntegrationRecord, IntegrationType } from './integration.types';

function buildSK(type: IntegrationType, userId: string, email: string): string {
  return `INTEGRATION#${type}#${userId}#${email}`;
}

export const integrationRepository = {
  async upsert(integration: IntegrationRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${integration.workspaceId}`,
          SK: buildSK(integration.type, integration.userId, integration.email),
          GSI6PK: `INTEGRATION#${integration.type}`,
          GSI6SK: `WS#${integration.workspaceId}#${integration.userId}#${integration.email}`,
          ...integration,
        },
      }),
    );
  },

  async get(
    workspaceId: string,
    type: IntegrationType,
    userId: string,
    email: string,
  ): Promise<IntegrationRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: buildSK(type, userId, email) },
      }),
    );
    return (result.Item as IntegrationRecord) ?? null;
  },

  async listByType(type: IntegrationType): Promise<IntegrationRecord[]> {
    const items: IntegrationRecord[] = [];
    let lastKey: Record<string, unknown> | undefined;

    do {
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          IndexName: 'GSI6',
          KeyConditionExpression: 'GSI6PK = :pk',
          FilterExpression: '#status = :connected',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':pk': `INTEGRATION#${type}`,
            ':connected': 'connected',
          },
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      items.push(...((result.Items ?? []) as IntegrationRecord[]));
      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    return items;
  },

  async listByWorkspace(
    workspaceId: string,
    type?: IntegrationType,
  ): Promise<IntegrationRecord[]> {
    const prefix = type ? `INTEGRATION#${type}#` : 'INTEGRATION#';

    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'attribute_not_exists(disconnectedAt)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': prefix,
        },
      }),
    );

    return (result.Items ?? []) as IntegrationRecord[];
  },

  async listByWorkspaceAndUser(
    workspaceId: string,
    userId: string,
    type?: IntegrationType,
  ): Promise<IntegrationRecord[]> {
    const prefix = type
      ? `INTEGRATION#${type}#${userId}#`
      : 'INTEGRATION#';

    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': prefix,
        },
      }),
    );

    const items = (result.Items ?? []) as IntegrationRecord[];
    // If no type filter, filter by userId in memory (since userId is embedded in SK)
    if (!type) {
      return items.filter((i) => i.userId === userId);
    }
    return items;
  },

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
};
