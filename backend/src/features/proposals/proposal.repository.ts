import {
  PutCommand,
  GetCommand,
  UpdateCommand,
  QueryCommand,
  DeleteCommand,
} from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type {
  ProposalRecord,
  ProposalShareRecord,
  ProposalViewEventRecord,
  ProposalAcceptanceRecord,
  ProposalSection,
  ProposalPricing,
} from './proposal.types';

interface ProposalWithSK extends ProposalRecord {
  SK: string;
}

export const proposalRepository = {
  async create(proposal: ProposalRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${proposal.workspaceId}`,
          SK: `PROPOSAL#${proposal.proposalId}`,
          ...proposal,
        },
      }),
    );
  },

  async getById(workspaceId: string, proposalId: string): Promise<ProposalWithSK | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `PROPOSAL#${proposalId}`,
        },
      }),
    );
    return (result.Item as ProposalWithSK) ?? null;
  },

  async list(
    workspaceId: string,
    opts: {
      status?: string;
      search?: string;
      sort?: string;
      limit?: number;
      cursor?: string;
    },
  ): Promise<{ items: ProposalRecord[]; cursor?: string }> {
    const limit = opts.limit ?? 50;

    const filterParts: string[] = [];
    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {
      ':pk': `WS#${workspaceId}`,
      ':prefix': 'PROPOSAL#',
    };

    if (opts.status) {
      filterParts.push('#status = :status');
      names['#status'] = 'status';
      values[':status'] = opts.status;
    }

    if (opts.search) {
      filterParts.push('contains(#search, :q)');
      names['#search'] = '_search';
      values[':q'] = opts.search.toLowerCase();
    }

    const hasFilter = filterParts.length > 0;
    const fetchLimit = limit * 3; // over-fetch to account for filters + sort in app

    let allItems: ProposalRecord[];
    let lastEvaluatedKey: Record<string, unknown> | undefined;

    if (hasFilter) {
      // FilterExpression + Limit: paginate to get accurate count (M-31)
      const params = {
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: filterParts.join(' AND '),
        ExpressionAttributeValues: values,
        ExpressionAttributeNames: names,
      };

      const accumulated: ProposalRecord[] = [];
      let exclusiveStartKey: Record<string, unknown> | undefined = opts.cursor
        ? JSON.parse(Buffer.from(opts.cursor, 'base64url').toString())
        : undefined;

      while (accumulated.length < fetchLimit) {
        const result = await ddb.send(
          new QueryCommand({
            ...params,
            Limit: 200,
            ExclusiveStartKey: exclusiveStartKey,
          }),
        );
        accumulated.push(...((result.Items ?? []) as ProposalRecord[]));
        exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
        if (!exclusiveStartKey) break;
      }

      allItems = accumulated;
      lastEvaluatedKey = exclusiveStartKey;
    } else {
      // No FilterExpression — single query is sufficient
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          ExpressionAttributeValues: values,
          Limit: fetchLimit,
          ...(opts.cursor
            ? {
                ExclusiveStartKey: JSON.parse(
                  Buffer.from(opts.cursor, 'base64url').toString(),
                ),
              }
            : {}),
        }),
      );
      allItems = (result.Items ?? []) as ProposalRecord[];
      lastEvaluatedKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    }

    // Sort in application layer — workspaces have small proposal counts
    if (opts.sort === 'oldest') {
      allItems = allItems.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    } else if (opts.sort === 'activity') {
      allItems = allItems.sort(
        (a, b) =>
          new Date(b.lastViewedAt ?? b.updatedAt).getTime() -
          new Date(a.lastViewedAt ?? a.updatedAt).getTime(),
      );
    } else if (opts.sort === 'value') {
      allItems = allItems.sort((a, b) => b.pricing.totalCents - a.pricing.totalCents);
    } else {
      // 'recent' — sort by updatedAt descending
      allItems = allItems.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
    }

    // Trim to requested limit
    const trimmed = allItems.slice(0, limit);

    const nextCursor = lastEvaluatedKey
      ? Buffer.from(JSON.stringify(lastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items: trimmed, cursor: nextCursor };
  },

  async update(
    workspaceId: string,
    sk: string,
    updates: Partial<
      Pick<
        ProposalRecord,
        | 'title'
        | 'status'
        | 'contactId'
        | 'contactName'
        | 'contactEmail'
        | 'dealId'
        | 'dealName'
        | 'sentAt'
        | 'sentTo'
        | 'sentToName'
        | 'shareToken'
        | 'shareExpiresAt'
        | 'viewCount'
        | 'lastViewedAt'
        | 'acceptedAt'
        | 'acceptedBy'
        | 'rejectedAt'
        | 'rejectionReason'
        | 'generationError'
        | 'aiModel'
        | 'aiCostCents'
        | 'updatedAt'
      > & { sections?: ProposalSection[]; pricing?: ProposalPricing }
    >,
  ): Promise<void> {
    const entries = Object.entries(updates).filter(([, v]) => v !== undefined);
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
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  },

  async updateSection(
    workspaceId: string,
    sk: string,
    sectionId: string,
    updates: { content?: string; title?: string },
    updatedAt: string,
  ): Promise<void> {
    // Load current proposal to find and update the section
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
      }),
    );

    if (!result.Item) {
      throw new Error(`Proposal not found: ${sk}`);
    }

    const proposal = result.Item as ProposalWithSK;
    const sections = [...(proposal.sections ?? [])];
    const idx = sections.findIndex((s) => s.id === sectionId);
    if (idx === -1) {
      throw new Error(`Section not found: ${sectionId}`);
    }

    const section = { ...sections[idx]! };
    if (updates.content !== undefined) section.content = updates.content;
    if (updates.title !== undefined) section.title = updates.title;
    sections[idx] = section;

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression: 'SET #sections = :s, #updatedAt = :u',
        ExpressionAttributeNames: {
          '#sections': 'sections',
          '#updatedAt': 'updatedAt',
        },
        ExpressionAttributeValues: {
          ':s': sections,
          ':u': updatedAt,
        },
      }),
    );
  },

  async delete(workspaceId: string, sk: string): Promise<void> {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
      }),
    );
  },

  // ─── Share Token Methods ───

  async createShare(share: ProposalShareRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `TOKEN#${share.token}`,
          SK: 'DATA',
          ...share,
        },
      }),
    );
  },

  async getShareByToken(token: string): Promise<ProposalShareRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `TOKEN#${token}`, SK: 'DATA' },
      }),
    );
    return (result.Item as ProposalShareRecord) ?? null;
  },

  async revokeShare(token: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `TOKEN#${token}`, SK: 'DATA' },
        UpdateExpression: 'SET #revoked = :r',
        ExpressionAttributeNames: { '#revoked': 'revoked' },
        ExpressionAttributeValues: { ':r': true },
      }),
    );
  },

  // ─── View Events ───

  async createViewEvent(event: ProposalViewEventRecord): Promise<void> {
    // Reverse timestamp so newest events appear first when queried
    const reverseTs = (9999999999999 - new Date(event.createdAt).getTime())
      .toString()
      .padStart(13, '0');

    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${event.workspaceId}`,
          SK: `VIEWEVENT#${event.proposalId}#${reverseTs}#${event.eventId}`,
          ...event,
        },
      }),
    );
  },

  async listViewEvents(
    workspaceId: string,
    proposalId: string,
    limit = 50,
  ): Promise<ProposalViewEventRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': `VIEWEVENT#${proposalId}#`,
        },
        Limit: limit,
        ScanIndexForward: true, // reverse-ts ordering means ascending SK = descending time
      }),
    );
    return (result.Items ?? []) as ProposalViewEventRecord[];
  },

  // ─── Acceptance ───

  async createAcceptance(acceptance: ProposalAcceptanceRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${acceptance.workspaceId}`,
          SK: `ACCEPTANCE#${acceptance.proposalId}`,
          ...acceptance,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    );
  },

  async getAcceptance(
    workspaceId: string,
    proposalId: string,
  ): Promise<ProposalAcceptanceRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `ACCEPTANCE#${proposalId}`,
        },
      }),
    );
    return (result.Item as ProposalAcceptanceRecord) ?? null;
  },

  // ─── Stats ───

  async getStats(workspaceId: string): Promise<{
    total: number;
    draft: number;
    sent: number;
    viewed: number;
    accepted: number;
    rejected: number;
    totalValueCents: number;
  }> {
    // Query all proposals for the workspace and aggregate in code
    // Acceptable for small per-workspace counts
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'PROPOSAL#',
        },
        ProjectionExpression: '#status, pricing',
        ExpressionAttributeNames: {
          '#status': 'status',
        },
      }),
    );

    const items = (result.Items ?? []) as Array<{
      status: string;
      pricing: { totalCents: number };
    }>;

    const stats = {
      total: items.length,
      draft: 0,
      sent: 0,
      viewed: 0,
      accepted: 0,
      rejected: 0,
      totalValueCents: 0,
    };

    for (const item of items) {
      switch (item.status) {
        case 'draft':
        case 'generating':
          stats.draft++;
          break;
        case 'sent':
          stats.sent++;
          break;
        case 'viewed':
          stats.viewed++;
          break;
        case 'accepted':
          stats.accepted++;
          break;
        case 'rejected':
          stats.rejected++;
          break;
      }
      stats.totalValueCents += item.pricing?.totalCents ?? 0;
    }

    return stats;
  },
};
