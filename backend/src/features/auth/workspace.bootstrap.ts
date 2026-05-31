/**
 * Minimal workspace bootstrap for signup flow.
 * Creates a default workspace, owner membership, and free subscription
 * when a new user signs up. Full workspace management is Sprint 4.
 */
import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ulid } from 'ulid';
import { ddb, TABLE } from '@/lib/ddb';
import type { Role, Tier } from '@/constants';

interface WorkspaceInfo {
  workspaceId: string;
  role: Role;
  tier: Tier;
}

export async function bootstrapWorkspace(
  userId: string,
  userName: string,
): Promise<WorkspaceInfo> {
  const workspaceId = `ws_${ulid()}`;
  const now = new Date().toISOString();
  const role: Role = 'owner';
  const tier: Tier = 'free';

  // Create workspace record
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: `WS#${workspaceId}`,
        SK: 'PROFILE',
        workspaceId,
        name: `${userName}'s Workspace`,
        ownerId: userId,
        tier,
        createdAt: now,
        updatedAt: now,
      },
    }),
  );

  // Create membership (workspace -> user)
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: `WS#${workspaceId}`,
        SK: `MEMBER#${userId}`,
        GSI1PK: `USER#${userId}`,
        GSI1SK: `WORKSPACE#${workspaceId}`,
        workspaceId,
        userId,
        role,
        createdAt: now,
      },
    }),
  );

  // Create free subscription
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: `WS#${workspaceId}`,
        SK: 'SUBSCRIPTION',
        workspaceId,
        tier,
        status: 'active',
        createdAt: now,
      },
    }),
  );

  return { workspaceId, role, tier };
}

export async function getWorkspaceInfoForUser(
  userId: string,
  lastWorkspaceId?: string,
): Promise<WorkspaceInfo | null> {
  // If we know the last workspace, get membership + subscription directly
  if (lastWorkspaceId) {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND SK = :sk',
        ExpressionAttributeValues: {
          ':pk': `WS#${lastWorkspaceId}`,
          ':sk': `MEMBER#${userId}`,
        },
        Limit: 1,
      }),
    );
    const membership = result.Items?.[0];
    if (membership) {
      const subResult = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk AND SK = :sk',
          ExpressionAttributeValues: {
            ':pk': `WS#${lastWorkspaceId}`,
            ':sk': 'SUBSCRIPTION',
          },
          Limit: 1,
        }),
      );
      const sub = subResult.Items?.[0];
      return {
        workspaceId: lastWorkspaceId,
        role: (membership.role as Role) ?? 'member',
        tier: (sub?.tier as Tier) ?? 'free',
      };
    }
  }

  // Fallback: find first workspace for user via GSI1
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk AND begins_with(GSI1SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `USER#${userId}`,
        ':prefix': 'WORKSPACE#',
      },
      Limit: 1,
    }),
  );

  const membership = result.Items?.[0];
  if (!membership) return null;

  const wsId = membership.workspaceId as string;
  const subResult = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'PK = :pk AND SK = :sk',
      ExpressionAttributeValues: {
        ':pk': `WS#${wsId}`,
        ':sk': 'SUBSCRIPTION',
      },
      Limit: 1,
    }),
  );
  const sub = subResult.Items?.[0];

  return {
    workspaceId: wsId,
    role: (membership.role as Role) ?? 'member',
    tier: (sub?.tier as Tier) ?? 'free',
  };
}
