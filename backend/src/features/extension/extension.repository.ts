import {
  PutCommand,
  QueryCommand,
  UpdateCommand,
  GetCommand,
} from '@aws-sdk/lib-dynamodb';
import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { DmConversationRecord, DmMessageRecord, DmSource } from './extension.types';

const NINETY_DAYS_S = 90 * 24 * 60 * 60;

/**
 * DynamoDB key patterns for extension DM data:
 *   PK: WS#<workspaceId>  SK: DM_CONV#<source>#<conversationId>               — conversation metadata
 *   PK: WS#<workspaceId>  SK: DM_MSG#<source>#<conversationId>#<reverseTs>#<messageId>  — messages (90-day TTL)
 */
export const extensionRepository = {
  // ── Conversations ──────────────────────────────────────

  async upsertConversation(conv: DmConversationRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${conv.workspaceId}`,
          SK: `DM_CONV#${conv.source}#${conv.conversationId}`,
          ...conv,
        },
      }),
    );
  },

  async getConversation(
    workspaceId: string,
    source: DmSource,
    conversationId: string,
  ): Promise<DmConversationRecord | null> {
    const result = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `DM_CONV#${source}#${conversationId}`,
        },
      }),
    );
    return (result.Item as DmConversationRecord) ?? null;
  },

  async listConversations(
    workspaceId: string,
    limit: number,
    cursor?: string,
  ): Promise<{ items: DmConversationRecord[]; cursor?: string }> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'DM_CONV#',
        },
        Limit: limit,
        ...(cursor ? { ExclusiveStartKey: JSON.parse(Buffer.from(cursor, 'base64url').toString()) } : {}),
      }),
    );

    const items = (result.Items ?? []) as DmConversationRecord[];
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },

  async updateConversationSync(
    workspaceId: string,
    source: DmSource,
    conversationId: string,
    isSynced: boolean,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `DM_CONV#${source}#${conversationId}`,
        },
        UpdateExpression: 'SET isSynced = :s, updatedAt = :now',
        ExpressionAttributeValues: {
          ':s': isSynced,
          ':now': now,
        },
        ConditionExpression: 'attribute_exists(PK)',
      }),
    );
  },

  async updateConversationLastMessage(
    workspaceId: string,
    source: DmSource,
    conversationId: string,
    lastMessageAt: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `DM_CONV#${source}#${conversationId}`,
        },
        UpdateExpression: 'SET lastMessageAt = :lm, updatedAt = :now',
        ExpressionAttributeValues: {
          ':lm': lastMessageAt,
          ':now': now,
        },
        ConditionExpression: 'attribute_exists(PK)',
      }),
    );
  },

  async updateConversationContact(
    workspaceId: string,
    source: DmSource,
    conversationId: string,
    contactId: string,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `DM_CONV#${source}#${conversationId}`,
        },
        UpdateExpression: 'SET contactId = :cid, updatedAt = :now',
        ExpressionAttributeValues: {
          ':cid': contactId,
          ':now': now,
        },
        ConditionExpression: 'attribute_exists(PK)',
      }),
    );
  },

  // ── Messages ───────────────────────────────────────────

  /**
   * Create a message record with idempotency check.
   * Returns true if inserted, false if duplicate.
   */
  async createMessage(msg: DmMessageRecord): Promise<boolean> {
    const reverseTs = String(9999999999999 - new Date(msg.timestamp).getTime());
    const ttl = Math.floor(Date.now() / 1000) + NINETY_DAYS_S;
    const sk = `DM_MSG#${msg.source}#${msg.conversationId}#${reverseTs}#${msg.messageId}`;

    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: {
            PK: `WS#${msg.workspaceId}`,
            SK: sk,
            ...msg,
            ttl,
          },
          ConditionExpression: 'attribute_not_exists(PK)',
        }),
      );
      return true;
    } catch (err) {
      if (err instanceof ConditionalCheckFailedException) {
        return false; // duplicate
      }
      throw err;
    }
  },

  async listMessagesByConversation(
    workspaceId: string,
    source: DmSource,
    conversationId: string,
    limit: number,
    cursor?: string,
  ): Promise<{ items: DmMessageRecord[]; cursor?: string }> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': `DM_MSG#${source}#${conversationId}#`,
        },
        Limit: limit,
        ...(cursor ? { ExclusiveStartKey: JSON.parse(Buffer.from(cursor, 'base64url').toString()) } : {}),
      }),
    );

    const items = (result.Items ?? []) as DmMessageRecord[];
    const nextCursor = result.LastEvaluatedKey
      ? Buffer.from(JSON.stringify(result.LastEvaluatedKey)).toString('base64url')
      : undefined;

    return { items, cursor: nextCursor };
  },
};
