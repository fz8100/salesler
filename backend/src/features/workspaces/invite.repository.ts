import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { InviteRecord } from './workspace.types';

export const inviteRepository = {
  async create(invite: InviteRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${invite.workspaceId}`,
          SK: `INVITE#${invite.inviteId}`,
          GSI2PK: `INVITE_TOKEN#${invite.tokenHash}`,
          GSI2SK: `WS#${invite.workspaceId}`,
          ...invite,
        },
      }),
    );
  },

  async getByTokenHash(tokenHash: string): Promise<InviteRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI2',
        KeyConditionExpression: 'GSI2PK = :pk',
        ExpressionAttributeValues: { ':pk': `INVITE_TOKEN#${tokenHash}` },
        Limit: 1,
      }),
    );
    return (result.Items?.[0] as InviteRecord) ?? null;
  },

  async getById(workspaceId: string, inviteId: string): Promise<InviteRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `INVITE#${inviteId}` },
      }),
    );
    return (result.Item as InviteRecord) ?? null;
  },

  async listByWorkspace(
    workspaceId: string,
    opts?: { statusFilter?: 'pending' },
  ): Promise<InviteRecord[]> {
    const params: ConstructorParameters<typeof QueryCommand>[0] = {
      TableName: TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `WS#${workspaceId}`,
        ':prefix': 'INVITE#',
      } as Record<string, unknown>,
    };

    // L-21: Filter to pending invites at DDB level when requested
    if (opts?.statusFilter === 'pending') {
      params.FilterExpression = '#status = :status';
      params.ExpressionAttributeNames = { '#status': 'status' };
      (params.ExpressionAttributeValues as Record<string, unknown>)[':status'] = 'pending';
    }

    const result = await ddb.send(new QueryCommand(params));
    return (result.Items ?? []) as InviteRecord[];
  },

  async markAccepted(
    workspaceId: string,
    inviteId: string,
    userId: string,
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `INVITE#${inviteId}` },
        UpdateExpression:
          'SET #status = :s, acceptedAt = :at, acceptedByUserId = :uid REMOVE GSI2PK, GSI2SK',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':s': 'accepted',
          ':at': new Date().toISOString(),
          ':uid': userId,
        },
      }),
    );
  },

  async cancel(workspaceId: string, inviteId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `INVITE#${inviteId}` },
        UpdateExpression: 'SET #status = :s REMOVE GSI2PK, GSI2SK',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':s': 'cancelled' },
      }),
    );
  },

  /** G12: Regenerate token for a resend — updates tokenHash, expiry, and GSI keys */
  async regenerateToken(
    workspaceId: string,
    inviteId: string,
    newTokenHash: string,
    newExpiresAt: number,
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `INVITE#${inviteId}` },
        UpdateExpression:
          'SET tokenHash = :th, GSI2PK = :g2pk, GSI2SK = :g2sk, expiresAt = :exp, createdAt = :now REMOVE acceptedAt, acceptedByUserId',
        ExpressionAttributeValues: {
          ':th': newTokenHash,
          ':g2pk': `INVITE_TOKEN#${newTokenHash}`,
          ':g2sk': `WS#${workspaceId}`,
          ':exp': newExpiresAt,
          ':now': new Date().toISOString(),
        },
      }),
    );
  },
};
