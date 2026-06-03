import type { EventBridgeHandler } from 'aws-lambda';
import { ddb, TABLE } from '@/lib/ddb';
import { QueryCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
  GoneException,
} from '@aws-sdk/client-apigatewaymanagementapi';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { wsReplayService } from '@/features/realtime/replay.service';

interface BroadcastDetail {
  channels: string[];
  payload: { type: string; [k: string]: unknown };
}

const wsClient = new ApiGatewayManagementApiClient({ endpoint: env.WS_API_ENDPOINT });

export const handler: EventBridgeHandler<string, BroadcastDetail, void> = async (event) => {
  const { channels, payload } = event.detail;

  if (!channels?.length || !payload?.type) {
    logger.warn('Broadcaster received malformed event', { detail: event.detail });
    return;
  }

  // 1. Persist to replay log BEFORE broadcasting (clients may fetch on reconnect)
  const messageId = await wsReplayService.save(channels, payload);

  // 2. Build the wire message
  const message = Buffer.from(
    JSON.stringify({
      ...payload,
      messageId,
      timestamp: new Date().toISOString(),
    }),
  );

  // 3. For each channel: query subscribers then fan out
  // H-39: Collect all subscribers across channels, then deduplicate by connectionId
  const allSubscribers: { connectionId: string; workspaceId: string; channel: string }[] = [];
  for (const channel of channels) {
    const subscribers = await getSubscribersForChannel(channel);
    for (const sub of subscribers) {
      allSubscribers.push({ ...sub, channel });
    }
  }

  // Deduplicate by connectionId to prevent duplicate delivery when a user
  // is subscribed to multiple channels that receive the same event
  const seen = new Set<string>();
  const uniqueSubscribers = allSubscribers.filter((sub) => {
    if (seen.has(sub.connectionId)) return false;
    seen.add(sub.connectionId);
    return true;
  });

  if (uniqueSubscribers.length > 0) {
    const results = await Promise.allSettled(
      uniqueSubscribers.map((sub) => deliverToConnection(sub.connectionId, sub.channel, message)),
    );

    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) {
      logger.warn('Broadcast partial failure', {
        channels,
        total: uniqueSubscribers.length,
        failed,
        eventType: payload.type,
      });
    }
  }

  logger.info('Broadcast complete', { channels, eventType: payload.type, messageId });
};

async function getSubscribersForChannel(
  channel: string,
): Promise<{ connectionId: string; workspaceId: string }[]> {
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `CHANSUB#${channel}`,
        ':prefix': 'CONN#',
      },
      ProjectionExpression: 'connectionId, workspaceId',
    }),
  );

  return (result.Items ?? []) as { connectionId: string; workspaceId: string }[];
}

async function deliverToConnection(
  connectionId: string,
  channel: string,
  message: Buffer,
): Promise<void> {
  try {
    await wsClient.send(
      new PostToConnectionCommand({
        ConnectionId: connectionId,
        Data: message,
      }),
    );
  } catch (err) {
    if (err instanceof GoneException) {
      // Stale connection — clean up
      await cleanupStaleConnection(connectionId, channel);
    } else {
      throw err;
    }
  }
}

async function cleanupStaleConnection(connectionId: string, knownChannel: string): Promise<void> {
  try {
    // Find all channels this connection was subscribed to
    const subResult = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `CONN#${connectionId}`,
          ':prefix': 'CHANSUB#',
        },
        ProjectionExpression: 'SK, channel',
      }),
    );

    const subs = (subResult.Items ?? []) as { SK: string; channel: string }[];

    const toDelete: { PK: string; SK: string }[] = [
      { PK: `CONN#${connectionId}`, SK: 'META' },
      ...subs.map((s) => ({ PK: `CONN#${connectionId}`, SK: s.SK })),
      ...subs.map((s) => ({ PK: `CHANSUB#${s.channel}`, SK: `CONN#${connectionId}` })),
    ];

    // Also remove the reverse pointer for the channel we just discovered was stale
    if (!subs.some((s) => s.channel === knownChannel)) {
      toDelete.push({ PK: `CHANSUB#${knownChannel}`, SK: `CONN#${connectionId}` });
    }

    const chunks = chunkArray(toDelete, 25);
    await Promise.all(
      chunks.map((chunk) =>
        ddb.send(
          new BatchWriteCommand({
            RequestItems: {
              [TABLE]: chunk.map((key) => ({ DeleteRequest: { Key: key } })),
            },
          }),
        ),
      ),
    );

    logger.info('Stale connection cleaned up', { connectionId });
  } catch (cleanupErr) {
    logger.error('Failed to cleanup stale connection', cleanupErr, { connectionId });
  }
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}
