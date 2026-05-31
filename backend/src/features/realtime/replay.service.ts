import { ddb, TABLE } from '@/lib/ddb';
import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ulid } from 'ulid';
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';

const EVENT_LOG_TTL_HOURS = 24;
const MAX_REPLAY_MESSAGES = 100;

export const wsReplayService = {
  /**
   * Persist event to the replay log for each channel.
   * PK: WS_EVENTS#<channel>, SK: <ulid messageId> (monotonically increasing)
   * TTL: 24 hours
   */
  async save(
    channels: string[],
    payload: { type: string; [k: string]: unknown },
  ): Promise<string> {
    const messageId = ulid();
    const ttl = Math.floor(Date.now() / 1000) + EVENT_LOG_TTL_HOURS * 3600;

    await Promise.all(
      channels.map((channel) =>
        ddb.send(
          new PutCommand({
            TableName: TABLE,
            Item: {
              PK: `WS_EVENTS#${channel}`,
              SK: messageId,
              payload,
              createdAt: new Date().toISOString(),
              expiresAt: ttl,
            },
          }),
        ),
      ),
    );

    return messageId;
  },

  /**
   * Replay missed messages to a connection since a given timestamp (ISO string).
   * Sends up to MAX_REPLAY_MESSAGES; if more exist, sends a replay.incomplete signal.
   */
  async replay(
    workspaceId: string,
    connectionId: string,
    since: string,
  ): Promise<void> {
    const wsClient = new ApiGatewayManagementApiClient({ endpoint: env.WS_API_ENDPOINT });
    const channel = `workspace:${workspaceId}`;

    // ULID is lexicographically comparable — convert since timestamp to a ULID prefix
    // We use the timestamp portion of the ULID (first 10 chars) to bound the query
    const sinceMs = new Date(since).getTime();
    const sinceUlid = encodeTime(sinceMs);

    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND SK > :since',
        ExpressionAttributeValues: {
          ':pk': `WS_EVENTS#${channel}`,
          ':since': sinceUlid,
        },
        ScanIndexForward: true,
        Limit: MAX_REPLAY_MESSAGES + 1,
      }),
    );

    const items = result.Items ?? [];
    const hasMore = items.length > MAX_REPLAY_MESSAGES;
    const toReplay = hasMore ? items.slice(0, MAX_REPLAY_MESSAGES) : items;

    for (const item of toReplay) {
      try {
        await wsClient.send(
          new PostToConnectionCommand({
            ConnectionId: connectionId,
            Data: Buffer.from(JSON.stringify({ ...item.payload, messageId: item.SK, replayed: true })),
          }),
        );
      } catch {
        // Connection gone during replay — stop
        break;
      }
    }

    if (hasMore) {
      try {
        await wsClient.send(
          new PostToConnectionCommand({
            ConnectionId: connectionId,
            Data: Buffer.from(JSON.stringify({ type: 'replay.incomplete', since })),
          }),
        );
      } catch {
        // ignore
      }
    }

    logger.info('WS replay complete', { connectionId, workspaceId, count: toReplay.length, hasMore });
  },
};

/**
 * Encode a timestamp (ms) into the first 10 chars of a ULID.
 * Used for range queries on ULID sort keys.
 */
function encodeTime(ms: number): string {
  const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let str = '';
  let now = ms;
  for (let i = 9; i >= 0; i--) {
    str = ENCODING[now % 32]! + str;
    now = Math.floor(now / 32);
  }
  return str;
}
