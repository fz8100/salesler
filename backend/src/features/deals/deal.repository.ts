import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { DealRecord } from './deal.types';

export const dealRepository = {
  async create(deal: DealRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${deal.workspaceId}`,
          SK: `DEAL#${deal.dealId}`,
          ...deal,
        },
      }),
    );
  },

  async countActive(workspaceId: string): Promise<number> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: '#status = :open AND attribute_not_exists(deletedAt)',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'DEAL#',
          ':open': 'open',
        },
        Select: 'COUNT',
      }),
    );
    return result.Count ?? 0;
  },

  async getById(workspaceId: string, dealId: string): Promise<DealRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `DEAL#${dealId}` },
      }),
    );
    return (result.Item as DealRecord) ?? null;
  },

  async list(
    workspaceId: string,
    opts: {
      limit?: number;
      cursor?: string;
      search?: string;
      stage?: string;
    } = {},
  ): Promise<{ items: DealRecord[]; cursor?: string }> {
    const limit = opts.limit ?? 50;

    // Filter: only deal items (not activities which share the DEAL# SK prefix)
    const filterParts: string[] = ['attribute_not_exists(deletedAt)', 'attribute_exists(#stage)'];
    const names: Record<string, string> = { '#stage': 'stage' };
    const values: Record<string, unknown> = {
      ':pk': `WS#${workspaceId}`,
      ':prefix': 'DEAL#',
    };

    if (opts.search) {
      filterParts.push('contains(#search, :q)');
      names['#search'] = '_search';
      values[':q'] = opts.search.toLowerCase();
    }

    if (opts.stage) {
      filterParts.push('#stage = :stage');
      names['#stage'] = 'stage';
      values[':stage'] = opts.stage;
    }

    const hasPostFilter = !!opts.search || !!opts.stage;
    let exclusiveStartKey = opts.cursor
      ? JSON.parse(Buffer.from(opts.cursor, 'base64url').toString())
      : undefined;

    // When a FilterExpression is present, DynamoDB applies Limit BEFORE filtering,
    // so we may get fewer results than requested. Loop to accumulate enough items.
    if (hasPostFilter) {
      const accumulated: DealRecord[] = [];
      const PAGE_SIZE = 200;

      while (accumulated.length < limit) {
        const result = await ddb.send(
          new QueryCommand({
            TableName: TABLE,
            KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
            FilterExpression: filterParts.join(' AND '),
            ExpressionAttributeValues: values,
            ...(Object.keys(names).length > 0 ? { ExpressionAttributeNames: names } : {}),
            Limit: PAGE_SIZE,
            ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
          }),
        );

        accumulated.push(...((result.Items ?? []) as DealRecord[]));
        exclusiveStartKey = result.LastEvaluatedKey;

        if (!exclusiveStartKey) break; // No more data
      }

      const items = accumulated.slice(0, limit);
      const nextCursor = accumulated.length > limit || exclusiveStartKey
        ? exclusiveStartKey
          ? Buffer.from(JSON.stringify(exclusiveStartKey)).toString('base64url')
          : undefined
        : undefined;

      return { items, cursor: nextCursor };
    }

    // No post-filter: single query with DDB-native Limit is correct
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: filterParts.join(' AND '),
        ExpressionAttributeValues: values,
        ...(Object.keys(names).length > 0 ? { ExpressionAttributeNames: names } : {}),
        Limit: limit,
        ...(exclusiveStartKey ? { ExclusiveStartKey: exclusiveStartKey } : {}),
      }),
    );

    const items = (result.Items ?? []) as DealRecord[];
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },

  async update(
    workspaceId: string,
    dealId: string,
    fields: Partial<
      Pick<
        DealRecord,
        | 'name'
        | 'value'
        | 'stage'
        | 'stageName'
        | 'contactId'
        | 'contactName'
        | 'companyId'
        | 'companyName'
        | 'ownerId'
        | 'ownerName'
        | 'closeDate'
        | 'notes'
        | 'notesEditedAt'
        | 'notesEditedBy'
        | 'snoozedUntil'
        | 'tags'
        | 'status'
        | 'wonLostReason'
        | 'wonLostAt'
        | 'daysInStage'
        | 'stageEnteredAt'
        | 'lastActivityAt'
        | '_search'
        | 'updatedAt'
        | 'userArchived'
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
        Key: { PK: `WS#${workspaceId}`, SK: `DEAL#${dealId}` },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  },

  async softDelete(workspaceId: string, dealId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `DEAL#${dealId}` },
        UpdateExpression: 'SET deletedAt = :now',
        ExpressionAttributeValues: { ':now': new Date().toISOString() },
      }),
    );
  },

  // Find deals owned by a specific user within a workspace (uses FilterExpression)
  async listByOwner(workspaceId: string, ownerId: string): Promise<DealRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'ownerId = :ownerId AND attribute_not_exists(deletedAt) AND attribute_exists(#stage)',
        ExpressionAttributeNames: { '#stage': 'stage' },
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'DEAL#',
          ':ownerId': ownerId,
        },
      }),
    );
    return (result.Items ?? []) as DealRecord[];
  },

  // Find deals associated with a contact (partition Query + filter — no full-table scan)
  async listByContact(workspaceId: string, contactId: string): Promise<DealRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'contactId = :contactId AND attribute_not_exists(deletedAt) AND attribute_exists(#stage)',
        ExpressionAttributeNames: { '#stage': 'stage' },
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'DEAL#',
          ':contactId': contactId,
        },
      }),
    );
    return (result.Items ?? []) as DealRecord[];
  },

  // S11.03: Find archived deals from a specific sender (negative feedback signal)
  async findArchivedBySender(workspaceId: string, senderEmail: string): Promise<DealRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'userArchived = :archived AND contains(#search, :sender) AND #src = :autoEmail',
        ExpressionAttributeNames: { '#search': '_search', '#src': 'source' },
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'DEAL#',
          ':archived': true,
          ':sender': senderEmail.toLowerCase(),
          ':autoEmail': 'auto_email',
        },
        Limit: 1,
      }),
    );
    return (result.Items?.[0] as DealRecord) ?? null;
  },

  // Find a deal created from a specific email (idempotency for ai-worker)
  async findBySourceEmail(workspaceId: string, emailId: string): Promise<DealRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: 'sourceEmailId = :emailId AND attribute_not_exists(deletedAt) AND attribute_exists(#stage)',
        ExpressionAttributeNames: { '#stage': 'stage' },
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'DEAL#',
          ':emailId': emailId,
        },
        Limit: 1,
      }),
    );
    return (result.Items?.[0] as DealRecord) ?? null;
  },

  // S11.01: Thread-to-deal mapping for multi-thread matching
  async putThreadMapping(workspaceId: string, threadId: string, dealId: string): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${workspaceId}`,
          SK: `THREAD#${threadId}`,
          dealId,
          createdAt: new Date().toISOString(),
        },
      }),
    );
  },

  async findDealByThreadId(workspaceId: string, threadId: string): Promise<string | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `THREAD#${threadId}` },
        ProjectionExpression: 'dealId',
      }),
    );
    return (result.Item?.dealId as string) ?? null;
  },
};
