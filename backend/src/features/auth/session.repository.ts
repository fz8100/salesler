import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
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

  async getByPreviousTokenHash(
    hash: string,
  ): Promise<{ userId: string; sessionId: string } | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `PREV_REFRESH#${hash}`, SK: 'POINTER' },
      }),
    );
    if (!result.Item) return null;
    return {
      userId: result.Item.userId as string,
      sessionId: result.Item.sessionId as string,
    };
  },

  async rotateRefreshToken(
    userId: string,
    sessionId: string,
    newHash: string,
    currentHash: string,
  ): Promise<void> {
    const now = Date.now();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: `SESSION#${sessionId}` },
        UpdateExpression:
          'SET previousRefreshTokenHash = refreshTokenHash, refreshTokenHash = :h, GSI7PK = :gsi, lastRotatedAt = :lr, lastUsedAt = :lu',
        // Atomic: only rotate if the current hash matches what we expect
        ConditionExpression: 'refreshTokenHash = :currentHash',
        ExpressionAttributeValues: {
          ':h': newHash,
          ':gsi': `REFRESH#${newHash}`,
          ':lr': now,
          ':lu': new Date().toISOString(),
          ':currentHash': currentHash,
        },
      }),
    );

    // Write a pointer item so getByPreviousTokenHash can detect token reuse.
    // TTL of 7 days allows DynamoDB to auto-clean expired pointers.
    const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `PREV_REFRESH#${currentHash}`,
          SK: 'POINTER',
          userId,
          sessionId,
          ttl: Math.floor(now / 1000) + SEVEN_DAYS_SECONDS,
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
