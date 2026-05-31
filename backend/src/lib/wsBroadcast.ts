import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
  GoneException,
} from '@aws-sdk/client-apigatewaymanagementapi';
import { ddb, TABLE } from './ddb';
import { env } from './env';
import { logger } from './logger';

/**
 * Post a message directly to WebSocket connections subscribed to given channels.
 * Used from ai-worker for streaming deltas (bypasses EventBridge for low-latency).
 */
export async function postToConnections(
  channels: string[],
  payload: { type: string; [k: string]: unknown },
): Promise<void> {
  if (!env.WS_API_ENDPOINT) return;

  const wsClient = new ApiGatewayManagementApiClient({ endpoint: env.WS_API_ENDPOINT });
  const message = Buffer.from(JSON.stringify(payload));
  const sent = new Set<string>();

  for (const channel of channels) {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `CHANSUB#${channel}`,
          ':prefix': 'CONN#',
        },
        ProjectionExpression: 'connectionId',
      }),
    );

    const connections = (result.Items ?? []) as { connectionId: string }[];

    for (const conn of connections) {
      if (sent.has(conn.connectionId)) continue;
      sent.add(conn.connectionId);

      try {
        await wsClient.send(
          new PostToConnectionCommand({
            ConnectionId: conn.connectionId,
            Data: message,
          }),
        );
      } catch (err) {
        if (err instanceof GoneException) {
          // Stale connection — skip (broadcaster cleanup handles it)
          logger.debug('Stale connection during stream', { connectionId: conn.connectionId });
        } else {
          logger.warn('Failed to post to connection', { connectionId: conn.connectionId, err });
        }
      }
    }
  }
}
