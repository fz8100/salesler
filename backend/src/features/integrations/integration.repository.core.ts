import { PutCommand, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { IntegrationRecord, IntegrationType } from './integration.types';

export function buildSK(type: IntegrationType, userId: string, email: string): string {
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
      // eslint-disable-next-line prefer-const
      let result: Record<string, unknown> = {};
      result = (await ddb.send(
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
      )) as unknown as Record<string, unknown>;
      items.push(...((result.Items ?? []) as IntegrationRecord[]));
      lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);

    return items;
  },

  async listByTypeForSync(type: IntegrationType): Promise<IntegrationRecord[]> {
    const items: IntegrationRecord[] = [];
    let lastKey: Record<string, unknown> | undefined;

    // Get connected integrations
    do {
      let result: Record<string, unknown> = {};
      result = (await ddb.send(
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
      )) as unknown as Record<string, unknown>;
      items.push(...((result.Items ?? []) as IntegrationRecord[]));
      lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);

    // Also get error-status integrations so they can be retried
    lastKey = undefined;
    do {
      let result: Record<string, unknown> = {};
      result = (await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          IndexName: 'GSI6',
          KeyConditionExpression: 'GSI6PK = :pk',
          FilterExpression: '#status = :error',
          ExpressionAttributeNames: { '#status': 'status' },
          ExpressionAttributeValues: {
            ':pk': `INTEGRATION#${type}`,
            ':error': 'error',
          },
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      )) as unknown as Record<string, unknown>;
      items.push(...((result.Items ?? []) as IntegrationRecord[]));
      lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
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
};
