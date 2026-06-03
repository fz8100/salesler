import { PutCommand, GetCommand, UpdateCommand, QueryCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { UserRecord } from './auth.types';

export const userRepository = {
  async create(user: UserRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `USER#${user.userId}`,
          SK: 'PROFILE',
          GSI5PK: `EMAIL#${user.email}`,
          GSI5SK: 'PROFILE',
          ...user,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    );
  },

  async getById(userId: string): Promise<UserRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
      }),
    );
    return (result.Item as UserRecord) ?? null;
  },

  async getByEmail(email: string): Promise<UserRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI5',
        KeyConditionExpression: 'GSI5PK = :pk AND GSI5SK = :sk',
        ExpressionAttributeValues: {
          ':pk': `EMAIL#${email}`,
          ':sk': 'PROFILE',
        },
        Limit: 1,
      }),
    );
    return (result.Items?.[0] as UserRecord) ?? null;
  },

  async update(
    userId: string,
    fields: {
      [K in
        | 'name'
        | 'passwordHash'
        | 'emailVerified'
        | 'lastWorkspaceId'
        | 'lockedUntil'
        | 'failedLoginAttempts'
        | 'failedLoginWindowStart'
        | 'verifyTokenHash'
        | 'verifyTokenExpiresAt'
        | 'resetTokenHash'
        | 'resetTokenExpiresAt'
        | 'onboardingStep'
        | 'onboardingCompletedAt'
        | 'timezone'
        | 'briefEnabled'
        | 'briefHour'
        | 'updatedAt']?: UserRecord[K] | null;
    },
  ): Promise<void> {
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return;

    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const setParts: string[] = [];
    const removeParts: string[] = [];

    for (const [key, value] of entries) {
      const alias = `#${key}`;
      names[alias] = key;
      if (value === null) {
        removeParts.push(alias);
      } else {
        const valAlias = `:${key}`;
        values[valAlias] = value;
        setParts.push(`${alias} = ${valAlias}`);
      }
    }

    let updateExpr = '';
    if (setParts.length > 0) updateExpr += `SET ${setParts.join(', ')}`;
    if (removeParts.length > 0) updateExpr += ` REMOVE ${removeParts.join(', ')}`;

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
        UpdateExpression: updateExpr.trim(),
        ExpressionAttributeNames: names,
        ...(Object.keys(values).length > 0 ? { ExpressionAttributeValues: values } : {}),
      }),
    );
  },

  async incrementFailedLogins(userId: string, windowStart: number): Promise<number> {
    const result = await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
        UpdateExpression:
          'SET failedLoginAttempts = if_not_exists(failedLoginAttempts, :zero) + :one, failedLoginWindowStart = if_not_exists(failedLoginWindowStart, :ws)',
        ExpressionAttributeValues: { ':one': 1, ':zero': 0, ':ws': windowStart },
        ReturnValues: 'ALL_NEW',
      }),
    );
    return Number(result.Attributes?.failedLoginAttempts ?? 0);
  },

  async clearFailedLogins(userId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: 'PROFILE' },
        UpdateExpression: 'REMOVE failedLoginAttempts, failedLoginWindowStart, lockedUntil',
      }),
    );
  },

  /** Look up a user by their hashed verify token. Used for token-only email verification. */
  async getByVerifyTokenHash(tokenHash: string): Promise<UserRecord | null> {
    const result = await ddb.send(
      new ScanCommand({
        TableName: TABLE,
        FilterExpression: 'SK = :sk AND begins_with(PK, :pkp) AND verifyTokenHash = :th',
        ExpressionAttributeValues: { ':sk': 'PROFILE', ':pkp': 'USER#', ':th': tokenHash },
        Limit: 500,
      }),
    );
    return (result.Items?.[0] as UserRecord) ?? null;
  },

  /** Look up a user by their hashed reset token. Used for token-only password reset. */
  async getByResetTokenHash(tokenHash: string): Promise<UserRecord | null> {
    const result = await ddb.send(
      new ScanCommand({
        TableName: TABLE,
        FilterExpression: 'SK = :sk AND begins_with(PK, :pkp) AND resetTokenHash = :th',
        ExpressionAttributeValues: { ':sk': 'PROFILE', ':pkp': 'USER#', ':th': tokenHash },
        Limit: 500,
      }),
    );
    return (result.Items?.[0] as UserRecord) ?? null;
  },
};
