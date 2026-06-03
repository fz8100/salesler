import {
  PutCommand,
  QueryCommand,
  UpdateCommand,
  DeleteCommand,
  BatchWriteCommand,
} from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import type { SlackChannelRecord, SlackMessageRecord } from './slack.types';

const NINETY_DAYS_S = 90 * 24 * 60 * 60;

/**
 * DynamoDB key patterns for Slack data:
 *   PK: WS#<workspaceId>  SK: SLACK_CHANNEL#<channelId>  — channel metadata per workspace
 *   PK: WS#<workspaceId>  SK: SLACK_MSG#<ts>             — individual Slack messages (90-day TTL)
 *
 * '#' separates the entity prefix from the ID, enabling begins_with() queries
 * (e.g. begins_with(SK, 'SLACK_CHANNEL#') to list all channels in a workspace).
 */
export const slackRepository = {
  // ── Channels ──────────────────────────────────────────

  async upsertChannel(channel: SlackChannelRecord): Promise<void> {
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${channel.workspaceId}`,
          SK: `SLACK_CHANNEL#${channel.channelId}`,
          ...channel,
        },
      }),
    );
  },

  async upsertChannelsBatch(channels: SlackChannelRecord[]): Promise<void> {
    const batches: SlackChannelRecord[][] = [];
    for (let i = 0; i < channels.length; i += 25) {
      batches.push(channels.slice(i, i + 25));
    }

    for (const batch of batches) {
      await ddb.send(
        new BatchWriteCommand({
          RequestItems: {
            [TABLE]: batch.map((ch) => ({
              PutRequest: {
                Item: {
                  PK: `WS#${ch.workspaceId}`,
                  SK: `SLACK_CHANNEL#${ch.channelId}`,
                  ...ch,
                },
              },
            })),
          },
        }),
      );
    }
  },

  async listChannels(workspaceId: string): Promise<SlackChannelRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':prefix': 'SLACK_CHANNEL#',
        },
      }),
    );

    return (result.Items ?? []) as SlackChannelRecord[];
  },

  async updateChannelMonitoring(
    workspaceId: string,
    channelId: string,
    isMonitored: boolean,
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `SLACK_CHANNEL#${channelId}`,
        },
        UpdateExpression: 'SET isMonitored = :m, updatedAt = :now',
        ExpressionAttributeValues: {
          ':m': isMonitored,
          ':now': now,
        },
        ConditionExpression: 'attribute_exists(PK)',
      }),
    );
  },

  async updateChannelLastMessage(
    workspaceId: string,
    channelId: string,
    timestamp: string,
  ): Promise<void> {
    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `SLACK_CHANNEL#${channelId}`,
        },
        UpdateExpression: 'SET lastMessageAt = :ts, updatedAt = :ts',
        ExpressionAttributeValues: { ':ts': timestamp },
        ConditionExpression: 'attribute_exists(PK)',
      }),
    );
  },

  async deleteChannels(workspaceId: string): Promise<void> {
    const channels = await this.listChannels(workspaceId);
    const batches: SlackChannelRecord[][] = [];
    for (let i = 0; i < channels.length; i += 25) {
      batches.push(channels.slice(i, i + 25));
    }

    for (const batch of batches) {
      await ddb.send(
        new BatchWriteCommand({
          RequestItems: {
            [TABLE]: batch.map((ch) => ({
              DeleteRequest: {
                Key: {
                  PK: `WS#${ch.workspaceId}`,
                  SK: `SLACK_CHANNEL#${ch.channelId}`,
                },
              },
            })),
          },
        }),
      );
    }
  },

  // ── Messages ──────────────────────────────────────────

  async putMessage(msg: SlackMessageRecord): Promise<void> {
    const ttl = Math.floor(Date.now() / 1000) + NINETY_DAYS_S;
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${msg.workspaceId}`,
          SK: `SLACK_MSG#${msg.ts}`,
          ...msg,
          ttl,
        },
      }),
    );
  },

  async getMessage(
    workspaceId: string,
    ts: string,
  ): Promise<SlackMessageRecord | null> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND SK = :sk',
        ExpressionAttributeValues: {
          ':pk': `WS#${workspaceId}`,
          ':sk': `SLACK_MSG#${ts}`,
        },
        Limit: 1,
      }),
    );

    return (result.Items?.[0] as SlackMessageRecord) ?? null;
  },

  async markProcessed(
    workspaceId: string,
    ts: string,
    activityId: string,
    contactId?: string,
    dealId?: string,
  ): Promise<void> {
    const updateParts = [
      'isProcessed = :t',
      'activityId = :aid',
    ];
    const values: Record<string, unknown> = {
      ':t': true,
      ':aid': activityId,
    };

    if (contactId) {
      updateParts.push('contactId = :cid');
      values[':cid'] = contactId;
    }
    if (dealId) {
      updateParts.push('dealId = :did');
      values[':did'] = dealId;
    }

    await ddb.send(
      new UpdateCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `SLACK_MSG#${ts}`,
        },
        UpdateExpression: `SET ${updateParts.join(', ')}`,
        ExpressionAttributeValues: values,
      }),
    );
  },

  async deleteChannel(workspaceId: string, channelId: string): Promise<void> {
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: {
          PK: `WS#${workspaceId}`,
          SK: `SLACK_CHANNEL#${channelId}`,
        },
      }),
    );
  },
};
