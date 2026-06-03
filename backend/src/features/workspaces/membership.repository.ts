import { PutCommand, GetCommand, QueryCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { MembershipRecord, WorkspaceWithRole } from './workspace.types';

/**
 * DynamoDB key patterns for memberships:
 *   PK: WS#<workspaceId>   SK: MEMBER#<userId>     — look up a member within a workspace
 *   GSI1PK: USER#<userId>  GSI1SK: WORKSPACE#<wid>  — list all workspaces for a user
 *
 * The '#' delimiter separates the entity prefix from the entity ID, enabling
 * begins_with() queries on the sort key to list all items of a given type.
 */
export const membershipRepository = {
  async create(membership: MembershipRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          // PK = WS#<workspaceId>, SK = MEMBER#<userId>
          PK: `WS#${membership.workspaceId}`,
          SK: `MEMBER#${membership.userId}`,
          // GSI1 inverts the access pattern: look up workspaces by user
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

  /**
   * M-35: Conditionally update role only if current role matches expectedCurrentRole.
   * Uses DDB conditional write to prevent race conditions in sole-owner protection.
   */
  async updateRoleConditional(
    workspaceId: string,
    userId: string,
    newRole: MembershipRecord['role'],
    expectedCurrentRole: MembershipRecord['role'],
  ): Promise<void> {
    const { UpdateCommand } = await import('@aws-sdk/lib-dynamodb');
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `MEMBER#${userId}` },
        UpdateExpression: 'SET #role = :newRole',
        ConditionExpression: 'attribute_exists(PK) AND #role = :expectedRole',
        ExpressionAttributeNames: { '#role': 'role' },
        ExpressionAttributeValues: {
          ':newRole': newRole,
          ':expectedRole': expectedCurrentRole,
        },
      }),
    );
  },

  /**
   * M-35: Conditionally remove a member only if their role is NOT 'owner'.
   * Uses DDB conditional write to ensure the last owner cannot be removed.
   */
  async removeIfNotOwner(workspaceId: string, userId: string): Promise<void> {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `MEMBER#${userId}` },
        ConditionExpression: 'attribute_exists(PK) AND #role <> :owner',
        ExpressionAttributeNames: { '#role': 'role' },
        ExpressionAttributeValues: { ':owner': 'owner' },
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
