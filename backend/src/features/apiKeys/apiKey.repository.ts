import {
  GetCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  TransactWriteItemsCommand,
} from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import { env } from '@/lib/env';
import type { ApiKeyRecord, ApiKeyHashRecord } from './apiKey.types';

const rawClient = new DynamoDBClient({ region: env.AWS_REGION });

export const apiKeyRepository = {
  /** Create main record + hash lookup atomically */
  async create(record: ApiKeyRecord): Promise<void> {
    const mainItem = marshall(
      {
        PK: `WS#${record.workspaceId}`,
        SK: `API_KEY#${record.keyId}`,
        ...record,
      },
      { removeUndefinedValues: true },
    );

    const hashItem = marshall({
      PK: `APIKEY_HASH#${record.tokenHash}`,
      SK: 'DATA',
      keyId: record.keyId,
      workspaceId: record.workspaceId,
    });

    await rawClient.send(
      new TransactWriteItemsCommand({
        TransactItems: [
          { Put: { TableName: TABLE, Item: mainItem } },
          { Put: { TableName: TABLE, Item: hashItem } },
        ],
      }),
    );
  },

  /** Lookup key by token hash, then fetch full record */
  async getByHash(tokenHash: string): Promise<ApiKeyRecord | null> {
    const hashResult = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `APIKEY_HASH#${tokenHash}`, SK: 'DATA' },
      }),
    );

    const hashRecord = hashResult.Item as ApiKeyHashRecord | undefined;
    if (!hashRecord) return null;

    const mainResult = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${hashRecord.workspaceId}`,
          SK: `API_KEY#${hashRecord.keyId}`,
        },
      }),
    );

    return (mainResult.Item as ApiKeyRecord) ?? null;
  },

  /** List API keys for a workspace */
  async listByWorkspace(
    workspaceId: string,
    limit: number,
  ): Promise<ApiKeyRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'API_KEY#',
        },
        Limit: limit,
      }),
    );

    return (result.Items ?? []) as ApiKeyRecord[];
  },

  /** Revoke: set revokedAt on main + delete hash lookup atomically */
  async revoke(
    workspaceId: string,
    keyId: string,
    tokenHash: string,
    now: string,
  ): Promise<void> {
    const mainKey = marshall({
      PK: `WS#${workspaceId}`,
      SK: `API_KEY#${keyId}`,
    });

    const hashKey = marshall({
      PK: `APIKEY_HASH#${tokenHash}`,
      SK: 'DATA',
    });

    await rawClient.send(
      new TransactWriteItemsCommand({
        TransactItems: [
          {
            Update: {
              TableName: TABLE,
              Key: mainKey,
              UpdateExpression: 'SET revokedAt = :now, updatedAt = :now',
              ExpressionAttributeValues: marshall({ ':now': now }),
            },
          },
          {
            Delete: {
              TableName: TABLE,
              Key: hashKey,
            },
          },
        ],
      }),
    );
  },

  /** Fire-and-forget lastUsedAt update */
  async updateLastUsed(
    workspaceId: string,
    keyId: string,
    timestamp: string,
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `API_KEY#${keyId}` },
        UpdateExpression: 'SET lastUsedAt = :ts',
        ExpressionAttributeValues: { ':ts': timestamp },
      }),
    );
  },

  /** Get a single key by id */
  async getById(
    workspaceId: string,
    keyId: string,
  ): Promise<ApiKeyRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `API_KEY#${keyId}` },
      }),
    );
    return (result.Item as ApiKeyRecord) ?? null;
  },
};
