import { PutCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { SessionRecord } from './auth.types';

export const sessionRepository = {
  async create(session: SessionRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `USER#${session.userId}`,
          SK: `SESSION#${session.sessionId}`,
          GSI7PK: `REFRESH#${session.refreshTokenHash}`,
          GSI7SK: `SESSION#${session.sessionId}`,
          ...session,
        },
      }),
    );
  },

  async getByRefreshTokenHash(hash: string): Promise<SessionRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI7',
        KeyConditionExpression: 'GSI7PK = :pk',
        ExpressionAttributeValues: { ':pk': `REFRESH#${hash}` },
        Limit: 1,
      }),
    );
    return (result.Items?.[0] as SessionRecord) ?? null;
  },

  async touch(userId: string, sessionId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: `SESSION#${sessionId}` },
        UpdateExpression: 'SET lastUsedAt = :lu',
        ExpressionAttributeValues: { ':lu': new Date().toISOString() },
      }),
    );
  },

  async rotateRefreshToken(userId: string, sessionId: string, newHash: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: `SESSION#${sessionId}` },
        UpdateExpression: 'SET refreshTokenHash = :h, GSI7PK = :gp, lastUsedAt = :lu',
        ExpressionAttributeValues: {
          ':h': newHash,
          ':gp': `REFRESH#${newHash}`,
          ':lu': new Date().toISOString(),
        },
      }),
    );
  },

  async revoke(userId: string, sessionId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: `SESSION#${sessionId}` },
        UpdateExpression: 'SET revokedAt = :r REMOVE GSI7PK, GSI7SK',
        ExpressionAttributeValues: { ':r': new Date().toISOString() },
      }),
    );
  },

  async revokeAllForUser(userId: string): Promise<void> {
    const revokedAt = new Date().toISOString();
    let exclusiveStartKey: Record<string, unknown> | undefined;

    // Paginate to handle users with many sessions
    do {
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          ExpressionAttributeValues: {
            ':pk': `USER#${userId}`,
            ':prefix': 'SESSION#',
          },
          ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
        }),
      );

      const sessions = (result.Items ?? []).filter((s) => !s.revokedAt);

      await Promise.all(
        sessions.map((s) =>
          ddb.send(
            new UpdateCommand({
              TableName: TABLE,
              Key: { PK: `USER#${userId}`, SK: s.SK as string },
              UpdateExpression: 'SET revokedAt = :r REMOVE GSI7PK, GSI7SK',
              ExpressionAttributeValues: { ':r': revokedAt },
            }),
          ),
        ),
      );

      exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (exclusiveStartKey);
  },
};
