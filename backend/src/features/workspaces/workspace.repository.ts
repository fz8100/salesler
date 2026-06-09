import { PutCommand, GetCommand, UpdateCommand, DeleteCommand, ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { WorkspaceRecord } from './workspace.types';

export const workspaceRepository = {
  async create(workspace: WorkspaceRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${workspace.workspaceId}`,
          SK: 'PROFILE',
          ...workspace,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    );
  },

  async getById(workspaceId: string): Promise<WorkspaceRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      }),
    );
    return (result.Item as WorkspaceRecord) ?? null;
  },

  async update(
    workspaceId: string,
    fields: {
      [K in 'name' | 'slug' | 'logoUrl' | 'emailSignature' | 'followupDefaultTone' | 'followupDefaultLength' | 'brandVoice' | 'defaultProposalTerms' | 'tier' | 'updatedAt' | 'deletedAt']?: WorkspaceRecord[K] | null;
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
        Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
        UpdateExpression: updateExpr.trim(),
        ExpressionAttributeNames: names,
        ...(Object.keys(values).length > 0 ? { ExpressionAttributeValues: values } : {}),
      }),
    );
  },

  async delete(workspaceId: string): Promise<void> {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      }),
    );
  },

  async listAll(): Promise<WorkspaceRecord[]> {
    const items: WorkspaceRecord[] = [];
    let lastKey: Record<string, unknown> | undefined;

    do {
      const result = await ddb.send(
        new ScanCommand({
          TableName: TABLE,
          FilterExpression: 'SK = :sk AND begins_with(PK, :prefix) AND attribute_not_exists(deletedAt)',
          ExpressionAttributeValues: {
            ':sk': 'PROFILE',
            ':prefix': 'WS#',
          },
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      items.push(...((result.Items ?? []) as WorkspaceRecord[]));
      lastKey = result.LastEvaluatedKey;
    } while (lastKey);

    return items;
  },
};
