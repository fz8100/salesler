import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { ContactRecord } from './contact.types';

export const contactRepository = {
  async create(contact: ContactRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${contact.workspaceId}`,
          SK: `CONTACT#${contact.contactId}`,
          ...contact,
        },
      }),
    );
  },

  async count(workspaceId: string): Promise<number> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'CONTACT#',
        },
        Select: 'COUNT',
      }),
    );
    return result.Count ?? 0;
  },

  async getById(workspaceId: string, contactId: string): Promise<ContactRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `CONTACT#${contactId}` },
      }),
    );
    return (result.Item as ContactRecord) ?? null;
  },

  async list(
    workspaceId: string,
    opts: {
      limit?: number;
      cursor?: string;
      search?: string;
    } = {},
  ): Promise<{ items: ContactRecord[]; cursor?: string }> {
    const limit = opts.limit ?? 50;

    // FilterExpression + Limit: paginate to get accurate count (M-16)
    const params = {
      TableName: TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      FilterExpression: opts.search
        ? 'contains(#search, :q) AND attribute_not_exists(deletedAt)'
        : 'attribute_not_exists(deletedAt)',
      ExpressionAttributeValues: {
        ':pk': `WS#${workspaceId}`,
        ':prefix': 'CONTACT#',
        ...(opts.search ? { ':q': opts.search.toLowerCase() } : {}),
      },
      ...(opts.search
        ? { ExpressionAttributeNames: { '#search': '_search' } }
        : {}),
    };

    const accumulated: ContactRecord[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined = opts.cursor
      ? JSON.parse(Buffer.from(opts.cursor, 'base64url').toString())
      : undefined;

    while (accumulated.length < limit) {
      const result = await ddb.send(
        new QueryCommand({
          ...params,
          Limit: 200,
          ExclusiveStartKey: exclusiveStartKey,
        }),
      );
      accumulated.push(...((result.Items ?? []) as ContactRecord[]));
      exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
      if (!exclusiveStartKey) break;
    }

    const items = accumulated.slice(0, limit);
    const nextCursor = exclusiveStartKey
      ? Buffer.from(JSON.stringify(exclusiveStartKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },

  async update(
    workspaceId: string,
    contactId: string,
    fields: Partial<
      Pick<
        ContactRecord,
        | 'firstName'
        | 'lastName'
        | 'displayName'
        | 'email'
        | 'title'
        | 'phone'
        | 'companyId'
        | 'companyName'
        | 'tags'
        | 'notes'
        | 'lastActivityAt'
        | 'emailDomain'
        | '_search'
        | 'updatedAt'
      >
    >,
  ): Promise<void> {
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return;

    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const setParts: string[] = [];

    for (const [key, value] of entries) {
      const alias = `#${key}`;
      names[alias] = key;
      const valAlias = `:${key}`;
      values[valAlias] = value;
      setParts.push(`${alias} = ${valAlias}`);
    }

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `CONTACT#${contactId}` },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  },

  // Find a contact by email address (partition Query + filter — no full-table scan)
  async findByEmail(workspaceId: string, email: string): Promise<ContactRecord | null> {
    // FilterExpression + Limit: paginate to find the matching item (M-16)
    const params = {
      TableName: TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      FilterExpression: '#email = :email AND attribute_not_exists(deletedAt)',
      ExpressionAttributeNames: { '#email': 'email' },
      ExpressionAttributeValues: {
        ':pk': `WS#${workspaceId}`,
        ':prefix': 'CONTACT#',
        ':email': email.toLowerCase(),
      },
    };

    let exclusiveStartKey: Record<string, unknown> | undefined;
    while (true) {
      const result = await ddb.send(
        new QueryCommand({
          ...params,
          Limit: 200,
          ExclusiveStartKey: exclusiveStartKey,
        }),
      );
      if (result.Items && result.Items.length > 0) {
        return result.Items[0] as ContactRecord;
      }
      exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
      if (!exclusiveStartKey) break;
    }
    return null;
  },

  async softDelete(workspaceId: string, contactId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `CONTACT#${contactId}` },
        UpdateExpression: 'SET deletedAt = :now',
        ExpressionAttributeValues: { ':now': new Date().toISOString() },
      }),
    );
  },
};
