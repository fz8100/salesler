import { PutCommand, GetCommand, QueryCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { MembershipRecord, WorkspaceWithRole } from './workspace.types';

export const membershipRepository = {
  async create(membership: MembershipRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${membership.workspaceId}`,
          SK: `MEMBER#${membership.userId}`,
          GSI1PK: `USER#${membership.userId}`,
          GSI1SK: `WORKSPACE#${membership.workspaceId}`,
          ...membership,
        },
      }),
    );
  },

  async get(workspaceId: string, userId: string): Promise<MembershipRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `MEMBER#${userId}` },
      }),
    );
    return (result.Item as MembershipRecord) ?? null;
  },

  async listByWorkspace(workspaceId: string): Promise<MembershipRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'MEMBER#',
        },
      }),
    );
    return (result.Items ?? []) as MembershipRecord[];
  },

  async listByUser(userId: string): Promise<WorkspaceWithRole[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk AND begins_with(GSI1SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'WORKSPACE#',
        },
      }),
    );
    return (result.Items ?? []).map((item) => ({
      workspaceId: item.workspaceId as string,
      name: '', // Will be enriched by service layer
      role: item.role as MembershipRecord['role'],
      tier: 'free' as const, // Will be enriched by service layer
    }));
  },

  async updateRole(
    workspaceId: string,
    userId: string,
    role: MembershipRecord['role'],
  ): Promise<void> {
    const { UpdateCommand } = await import('@aws-sdk/lib-dynamodb');
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `MEMBER#${userId}` },
        UpdateExpression: 'SET #role = :role',
        ExpressionAttributeNames: { '#role': 'role' },
        ExpressionAttributeValues: { ':role': role },
      }),
    );
  },

  async remove(workspaceId: string, userId: string): Promise<void> {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `MEMBER#${userId}` },
      }),
    );
  },

  async countMembers(workspaceId: string): Promise<number> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'MEMBER#',
        },
        Select: 'COUNT',
      }),
    );
    return result.Count ?? 0;
  },
};
