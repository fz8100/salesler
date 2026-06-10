import { PutCommand, GetCommand, UpdateCommand, DeleteCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { VoiceMemoRecord } from './voice.types';

export const voiceRepository = {
  async create(memo: VoiceMemoRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${memo.workspaceId}`,
          SK: `VOICE_MEMO#${memo.memoId}`,
          GSI1PK: memo.dealId ? `WS#${memo.workspaceId}#DEAL#${memo.dealId}` : undefined,
          GSI1SK: memo.dealId ? `VOICE_MEMO#${memo.createdAt}` : undefined,
          ...memo,
        },
      }),
    );
  },

  async getById(workspaceId: string, memoId: string): Promise<VoiceMemoRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `VOICE_MEMO#${memoId}` },
      }),
    );
    return (result.Item as VoiceMemoRecord) ?? null;
  },

  async update(
    workspaceId: string,
    memoId: string,
    fields: Partial<Pick<VoiceMemoRecord, 'transcript' | 'dealId' | 'title' | 'insights' | 'status' | 'audioDurationSeconds'>>,
  ): Promise<void> {
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return;

    const names: Record<string, string> = {};
    const values: Record<string, unknown> = {};
    const setParts: string[] = [];

    for (const [key, value] of entries) {
      const alias = `#${key}`;
      const valAlias = `:${key}`;
      names[alias] = key;
      values[valAlias] = value;
      setParts.push(`${alias} = ${valAlias}`);
    }

    // Update GSI1 keys if dealId changed
    if (fields.dealId !== undefined) {
      names['#gsi1pk'] = 'GSI1PK';
      names['#gsi1sk'] = 'GSI1SK';
      if (fields.dealId) {
        values[':gsi1pk'] = `WS#${workspaceId}#DEAL#${fields.dealId}`;
        values[':gsi1sk'] = `VOICE_MEMO#${new Date().toISOString()}`;
        setParts.push('#gsi1pk = :gsi1pk', '#gsi1sk = :gsi1sk');
      } else {
        setParts.push('#gsi1pk = :null', '#gsi1sk = :null');
        values[':null'] = null;
      }
    }

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `VOICE_MEMO#${memoId}` },
        UpdateExpression: `SET ${setParts.join(', ')}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
      }),
    );
  },

  async delete(workspaceId: string, memoId: string): Promise<void> {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `VOICE_MEMO#${memoId}` },
      }),
    );
  },

  async listByWorkspace(
    workspaceId: string,
    limit: number,
    cursor?: string,
  ): Promise<{ memos: VoiceMemoRecord[]; nextCursor?: string }> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'VOICE_MEMO#',
        },
        ScanIndexForward: false,
        Limit: limit,
        ...(cursor ? { ExclusiveStartKey: JSON.parse(Buffer.from(cursor, 'base64url').toString()) } : {}),
      }),
    );

    const memos = (result.Items ?? []) as VoiceMemoRecord[];
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { memos, nextCursor };
  },

  async listByDeal(
    workspaceId: string,
    dealId: string,
    limit: number,
  ): Promise<VoiceMemoRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        IndexName: 'GSI1',
        KeyConditionExpression: 'GSI1PK = :pk AND begins_with(GSI1SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}#DEAL#${dealId}`,
          ':prefix': 'VOICE_MEMO#',
        },
        ScanIndexForward: false,
        Limit: limit,
      }),
    );

    return (result.Items ?? []) as VoiceMemoRecord[];
  },

  async getMonthlyUsage(workspaceId: string, yearMonth: string): Promise<number> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `VOICE_USAGE#${yearMonth}` },
        ProjectionExpression: 'minutesUsed',
      }),
    );
    return (result.Item as { minutesUsed?: number } | undefined)?.minutesUsed ?? 0;
  },

  async incrementUsage(workspaceId: string, yearMonth: string, minutes: number): Promise<void> {
    const now = new Date();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1));
    const expiresAt = Math.floor(nextMonth.getTime() / 1000);

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `VOICE_USAGE#${yearMonth}` },
        UpdateExpression: 'ADD minutesUsed :min SET expiresAt = if_not_exists(expiresAt, :exp)',
        ExpressionAttributeValues: { ':min': minutes, ':exp': expiresAt },
      }),
    );
  },

  // S14.04: List voice memos with expired audio retention (for S3 cleanup)
  async listExpiredAudio(workspaceId: string): Promise<Array<{ memoId: string; audioS3Key: string }>> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        FilterExpression: '#deleteAt <= :now AND attribute_exists(#s3key)',
        ExpressionAttributeNames: {
          '#deleteAt': 'audioDeleteAt',
          '#s3key': 'audioS3Key',
        },
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'VOICE_MEMO#',
          ':now': nowSeconds,
        },
        ProjectionExpression: 'memoId, audioS3Key',
      }),
    );
    return (result.Items ?? []) as Array<{ memoId: string; audioS3Key: string }>;
  },

  // S14.04: Clear audioS3Key after S3 deletion (record stays for transcript until DDB TTL)
  async clearAudioKey(workspaceId: string, memoId: string): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: { PK: `WS#${workspaceId}`, SK: `VOICE_MEMO#${memoId}` },
        UpdateExpression: 'REMOVE #s3key',
        ExpressionAttributeNames: { '#s3key': 'audioS3Key' },
      }),
    );
  },
};
