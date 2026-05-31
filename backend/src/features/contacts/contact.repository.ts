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

    const result = await ddb.send(
      new QueryCommand({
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
        Limit: limit,
        ...(opts.cursor
          ? { ExclusiveStartKey: JSON.parse(Buffer.from(opts.cursor, 'base64url').toString()) }
          : {}),
      }),
    );

    const items = (result.Items ?? []) as ContactRecord[];
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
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
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: '#email = :email AND attribute_not_exists(deletedAt)',
        ExpressionAttributeNames: { '#email': 'email' },
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'CONTACT#',
          ':email': email.toLowerCase(),
        },
        Limit: 1,
      }),
    );
    return (result.Items?.[0] as ContactRecord) ?? null;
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
