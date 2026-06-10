import { PutCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { EmailRecord } from './email.types';

interface EmailWithSK extends EmailRecord {
  SK: string;
}

export const emailRepository = {
  async create(email: EmailRecord): Promise<void> {
    // Reverse timestamp for newest-first ordering
    const reverseTs = (9999999999999 - new Date(email.receivedAt).getTime())
      .toString()
      .padStart(13, '0');

    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${email.workspaceId}`,
          SK: `EMAIL#${reverseTs}#${email.emailId}`,
          // GSI for thread queries
          GSI8PK: `THREAD#${email.workspaceId}#${email.threadId}`,
          GSI8SK: email.receivedAt,
          // GSI for message-id dedup
          GSI9PK: `MSGID#${email.workspaceId}`,
          GSI9SK: email.messageId,
          ...email,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    );
  },

  async getById(workspaceId: string, emailId: string): Promise<EmailWithSK | null> {
    // DynamoDB Limit is applied BEFORE FilterExpression, so Limit: 1 with
    // a filter would only check the first scanned item. We must scan all
    // EMAIL# items and let the filter find the match.
    let lastKey: Record<string, unknown> | undefined;
    do {
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          FilterExpression: 'emailId = :eid',
          ExpressionAttributeValues: {
            ':pk': `WS#${workspaceId}`,
            ':prefix': 'EMAIL#',
            ':eid': emailId,
          },
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      if (result.Items && result.Items.length > 0) {
        return result.Items[0] as EmailWithSK;
      }
      lastKey = result.LastEvaluatedKey;
    } while (lastKey);
    return null;
  },

  async existsByMessageId(workspaceId: string, messageId: string): Promise<boolean> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI9',
        KeyConditionExpression: 'GSI9PK = :pk AND GSI9SK = :sk',
        ExpressionAttributeValues: {
          ':pk': `MSGID#${workspaceId}`,
          ':sk': messageId,
        },
        Limit: 1,
        Select: 'COUNT',
      }),
    );
    return (result.Count ?? 0) > 0;
  },

  async list(
    workspaceId: string,
    opts: {
      limit?: number;
      cursor?: string;
      unread?: boolean;
      search?: string;
      linked?: boolean;
      isSalesEmail?: boolean;
      sortBy?: 'date' | 'from' | 'subject';
      sortOrder?: 'asc' | 'desc';
    } = {},
  ): Promise<{ items: EmailRecord[]; cursor?: string }> {
    const limit = opts.limit ?? 50;

    const filterParts: string[] = [];
    const values: Record<string, unknown> = {
      ':pk': `WS#${workspaceId}`,
      ':prefix': 'EMAIL#',
    };
    const names: Record<string, string> = {};

    if (opts.unread === true) {
      filterParts.push('isRead = :unread');
      values[':unread'] = false;
    }

    if (opts.linked === true) {
      filterParts.push('attribute_exists(dealId)');
    } else if (opts.linked === false) {
      filterParts.push('attribute_not_exists(dealId)');
    }

    if (opts.search) {
      filterParts.push('contains(#search, :q)');
      names['#search'] = '_search';
      values[':q'] = opts.search.toLowerCase();
    }

    if (opts.isSalesEmail === true) {
      filterParts.push('isSalesEmail = :isSalesEmail');
      values[':isSalesEmail'] = true;
    }

    // For date sort, DDB reverse-timestamp SK gives newest-first by default.
    // ScanIndexForward=true gives oldest-first (ascending).
    const isDateSort = !opts.sortBy || opts.sortBy === 'date';
    const wantAsc = opts.sortOrder === 'asc';
    // Default DDB order is newest-first (desc). Flip if asc requested.
    const scanForward = isDateSort ? wantAsc : false;

    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ...(filterParts.length > 0
          ? { FilterExpression: filterParts.join(' AND ') }
          : {}),
        ExpressionAttributeValues: values,
        ...(Object.keys(names).length > 0
          ? { ExpressionAttributeNames: names }
          : {}),
        Limit: limit,
        ScanIndexForward: scanForward,
        ...(opts.cursor
          ? { ExclusiveStartKey: JSON.parse(Buffer.from(opts.cursor, 'base64url').toString()) }
          : {}),
      }),
    );

    let items = (result.Items ?? []) as EmailRecord[];

    // In-memory sort for non-date fields (no GSI available)
    if (!isDateSort && items.length > 1) {
      const field = opts.sortBy!;
      items.sort((a, b) => {
        const av = field === 'from' ? (a.from ?? '') : (a.subject ?? '');
        const bv = field === 'from' ? (b.from ?? '') : (b.subject ?? '');
        const cmp = av.localeCompare(bv);
        return wantAsc ? cmp : -cmp;
      });
    }

    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },

  async listByThread(
    workspaceId: string,
    threadId: string,
  ): Promise<EmailRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI8',
        KeyConditionExpression: 'GSI8PK = :pk',
        ExpressionAttributeValues: {
          ':pk': `THREAD#${workspaceId}#${threadId}`,
        },
        ScanIndexForward: true,
      }),
    );
    return (result.Items ?? []) as EmailRecord[];
  },

  async markRead(
    workspaceId: string,
    sk: string,
    isRead: boolean,
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression: 'SET isRead = :r',
        ExpressionAttributeValues: { ':r': isRead },
      }),
    );
  },

  async linkToDeal(
    workspaceId: string,
    sk: string,
    dealId: string | null,
    dealName?: string,
  ): Promise<void> {
    if (dealId) {
      const expr = dealName
        ? 'SET dealId = :d, dealName = :dn'
        : 'SET dealId = :d';
      const values: Record<string, unknown> = { ':d': dealId };
      if (dealName) values[':dn'] = dealName;
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `WS#${workspaceId}`, SK: sk },
          UpdateExpression: expr,
          ExpressionAttributeValues: values,
        }),
      );
    } else {
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `WS#${workspaceId}`, SK: sk },
          UpdateExpression: 'REMOVE dealId, dealName',
        }),
      );
    }
  },

  /** Return the most recent outbound emails for a workspace (for writing style sampling). */
  async listSent(workspaceId: string, limit: number): Promise<EmailRecord[]> {
    // EMAIL# SK uses reverse timestamp, so default scan order = newest first.
    // Accumulate outbound emails until we reach the requested limit.
    const accumulated: EmailRecord[] = [];
    let lastKey: Record<string, unknown> | undefined;

    while (accumulated.length < limit) {
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          FilterExpression: '#dir = :outbound',
          ExpressionAttributeNames: { '#dir': 'direction' },
          ExpressionAttributeValues: {
            ':pk': `WS#${workspaceId}`,
            ':prefix': 'EMAIL#',
            ':outbound': 'outbound',
          },
          Limit: 50,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      accumulated.push(...((result.Items ?? []) as EmailRecord[]));
      lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
      if (!lastKey) break;
    }

    return accumulated.slice(0, limit);
  },

  /** Find the most recent emails linked to a specific deal. */
  async listByDeal(workspaceId: string, dealId: string, limit: number = 10): Promise<EmailRecord[]> {
    const accumulated: EmailRecord[] = [];
    let lastKey: Record<string, unknown> | undefined;

    while (accumulated.length < limit) {
      const result = await ddb.send(
        new QueryCommand({
          TableName: TABLE,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
          FilterExpression: 'dealId = :dealId',
          ExpressionAttributeValues: {
            ':pk': `WS#${workspaceId}`,
            ':prefix': 'EMAIL#',
            ':dealId': dealId,
          },
          Limit: 50,
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      accumulated.push(...((result.Items ?? []) as EmailRecord[]));
      lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
      if (!lastKey) break;
    }

    return accumulated.slice(0, limit);
  },

  async archive(workspaceId: string, sk: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression: 'SET archivedAt = :now',
        ExpressionAttributeValues: { ':now': new Date().toISOString() },
      }),
    );
  },

  async snooze(workspaceId: string, sk: string, until: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression: 'SET snoozedUntil = :until',
        ExpressionAttributeValues: { ':until': until },
      }),
    );
  },

  async updateClassification(
    workspaceId: string,
    sk: string,
    classification: {
      isSalesEmail: boolean;
      classificationConfidence: number;
      classificationCategory: string;
    },
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: sk },
        UpdateExpression:
          'SET isSalesEmail = :isSalesEmail, classificationConfidence = :conf, classificationCategory = :cat',
        ExpressionAttributeValues: {
          ':isSalesEmail': classification.isSalesEmail,
          ':conf': classification.classificationConfidence,
          ':cat': classification.classificationCategory,
        },
      }),
    );
  },
};
