import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { CompanyRecord } from './contact.types';

export const companyRepository = {
  async create(company: CompanyRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${company.workspaceId}`,
          SK: `COMPANY#${company.companyId}`,
          ...company,
        },
      }),
    );
  },

  async getById(workspaceId: string, companyId: string): Promise<CompanyRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `COMPANY#${companyId}` },
      }),
    );
    return (result.Item as CompanyRecord) ?? null;
  },

  async list(
    workspaceId: string,
    opts: {
      limit?: number;
      cursor?: string;
      search?: string;
    } = {},
  ): Promise<{ items: CompanyRecord[]; cursor?: string }> {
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
          ':prefix': 'COMPANY#',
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

    const items = (result.Items ?? []) as CompanyRecord[];
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },

  async update(
    workspaceId: string,
    companyId: string,
    fields: Partial<
      Pick<
        CompanyRecord,
        | 'name'
        | 'domain'
        | 'website'
        | 'industry'
        | 'tags'
        | 'notes'
        | 'peopleCount'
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
        Key: { PK: `WS#${workspaceId}`, SK: `COMPANY#${companyId}` },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  },

  // Find a company by domain (partition Query + filter — no full-table scan)
  async findByDomain(workspaceId: string, domain: string): Promise<CompanyRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: '#domain = :domain AND attribute_not_exists(deletedAt)',
        ExpressionAttributeNames: { '#domain': 'domain' },
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'COMPANY#',
          ':domain': domain.toLowerCase(),
        },
        Limit: 1,
      }),
    );
    return (result.Items?.[0] as CompanyRecord) ?? null;
  },

  async softDelete(workspaceId: string, companyId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `COMPANY#${companyId}` },
        UpdateExpression: 'SET deletedAt = :now',
        ExpressionAttributeValues: { ':now': new Date().toISOString() },
      }),
    );
  },
};
