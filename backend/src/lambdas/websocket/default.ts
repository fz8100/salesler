import type { APIGatewayProxyWebsocketHandlerV2 } from 'aws-lambda';
import { z } from 'zod';
import { ddb, TABLE } from '@/lib/ddb';
import { GetCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
} from '@aws-sdk/client-apigatewaymanagementapi';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { verifyJwt } from '@/lib/jwt';
import { wsReplayService } from '@/features/realtime/replay.service';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';

const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ping'), token: z.string().optional() }),
  z.object({ type: z.literal('auth'), token: z.string() }),
  z.object({ type: z.literal('subscribe'), channels: z.array(z.string()).max(20) }),
  z.object({ type: z.literal('unsubscribe'), channels: z.array(z.string()).max(20) }),
  z.object({ type: z.literal('replay'), since: z.string().datetime() }),
]);

type ConnMeta = {
  userId: string;
  workspaceId: string;
  isSuperAdmin: boolean;
};

export const handler: APIGatewayProxyWebsocketHandlerV2 = async (event) => {
  const connectionId = event.requestContext.connectionId;
  const wsClient = new ApiGatewayManagementApiClient({ endpoint: env.WS_API_ENDPOINT });

  try {
    const body = JSON.parse(event.body ?? '{}') as unknown;
    const parsed = ClientMessageSchema.parse(body);

    // Load connection metadata for authorization
    const connResult = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `CONN#${connectionId}`, SK: 'META' },
      }),
    );

    if (!connResult.Item) {
      return { statusCode: 401, body: 'Unknown connection' };
    }

    const conn = connResult.Item as ConnMeta & { PK: string; SK: string };

    switch (parsed.type) {
      case 'auth': {
        // Authenticate a connection that was opened without a query-param token
        try {
          const claims = verifyJwt(parsed.token);
          const expiresAt = Math.floor(Date.now() / 1000) + 2 * 3600;
          await ddb.send(
            new UpdateCommand({
              TableName: TABLE,
              Key: { PK: `CONN#${connectionId}`, SK: 'META' },
              UpdateExpression: 'SET userId = :uid, workspaceId = :ws, isSuperAdmin = :sa, authenticated = :auth, expiresAt = :exp',
              ExpressionAttributeValues: {
                ':uid': claims.sub,
                ':ws': claims.ws,
                ':sa': claims.sa === true,
                ':auth': true,
                ':exp': expiresAt,
              },
            }),
          );
          await wsClient.send(
            new PostToConnectionCommand({
              ConnectionId: connectionId,
              Data: Buffer.from(JSON.stringify({ type: 'authenticated' })),
            }),
          );
        } catch (err) {
          logger.warn('WS auth message failed', { connectionId, err });
          return { statusCode: 401, body: 'Invalid token' };
        }
        break;
      }

      case 'ping': {
        if (parsed.token) {
          try {
            verifyJwt(parsed.token);
          } catch (err) {
            logger.warn('WS ping token validation failed', { connectionId, err });
            await wsClient.send(
              new PostToConnectionCommand({
                ConnectionId: connectionId,
                Data: Buffer.from(JSON.stringify({ type: 'error', code: 'token_expired', message: 'Token expired or invalid' })),
              })
            );
            return { statusCode: 401, body: 'Invalid token' };
          }
        }

        // Refresh connection TTL on heartbeat (presence keepalive)
        const pingExpiry = Math.floor(Date.now() / 1000) + 2 * 3600;
        await Promise.all([
          ddb.send(
            new UpdateCommand({
              TableName: TABLE,
              Key: { PK: `CONN#${connectionId}`, SK: 'META' },
              UpdateExpression: 'SET expiresAt = :exp, lastSeenAt = :now',
              ExpressionAttributeValues: {
                ':exp': pingExpiry,
                ':now': new Date().toISOString(),
              },
            }),
          ),
          wsClient.send(
            new PostToConnectionCommand({
              ConnectionId: connectionId,
              Data: Buffer.from(JSON.stringify({ type: 'pong', timestamp: Date.now() })),
            }),
          ),
        ]);
        break;
      }

      case 'subscribe': {
        const authChecks = await Promise.all(
          parsed.channels.map(async (ch) => ({ ch, ok: await isAuthorized(ch, conn) })),
        );
        const authorized = authChecks.filter((r) => r.ok).map((r) => r.ch);
        if (authorized.length === 0) break;

        const expiresAt = Math.floor(Date.now() / 1000) + 2 * 3600;
        const items: { PK: string; SK: string; [k: string]: unknown }[] = [];

        for (const channel of authorized) {
          // Forward pointer: CONN#/CHANSUB# (for disconnect cleanup)
          items.push({
            PK: `CONN#${connectionId}`,
            SK: `CHANSUB#${channel}`,
            connectionId,
            channel,
            workspaceId: conn.workspaceId,
            expiresAt,
          });
          // Reverse pointer: CHANSUB#/CONN# (for broadcaster)
          items.push({
            PK: `CHANSUB#${channel}`,
            SK: `CONN#${connectionId}`,
            connectionId,
            workspaceId: conn.workspaceId,
            expiresAt,
          });
        }

        const chunks = chunkArray(items, 25);
        await Promise.all(
          chunks.map((chunk) =>
            ddb.send(
              new BatchWriteCommand({
                RequestItems: {
                  [TABLE]: chunk.map((item) => ({ PutRequest: { Item: item } })),
                },
              }),
            ),
          ),
        );

        await wsClient.send(
          new PostToConnectionCommand({
            ConnectionId: connectionId,
            Data: Buffer.from(
              JSON.stringify({ type: 'subscribed', channels: authorized }),
            ),
          }),
        );
        break;
      }

      case 'unsubscribe': {
        const toDelete: { PK: string; SK: string }[] = [];
        for (const channel of parsed.channels) {
          toDelete.push({ PK: `CONN#${connectionId}`, SK: `CHANSUB#${channel}` });
          toDelete.push({ PK: `CHANSUB#${channel}`, SK: `CONN#${connectionId}` });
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
        break;
      }

      case 'replay': {
        await wsReplayService.replay(conn.workspaceId, connectionId, parsed.since);
        break;
      }
    }

    return { statusCode: 200, body: 'OK' };
  } catch (err) {
    logger.error('WS default handler failed', err, { connectionId });
    return { statusCode: 400, body: 'Bad request' };
  }
};

/**
 * Server-side authorization for channel subscriptions.
 * Server is the truth — never trust client-supplied channel targets blindly.
 */
async function isAuthorized(channel: string, conn: ConnMeta): Promise<boolean> {
  const colonIdx = channel.indexOf(':');
  if (colonIdx === -1) return false;
  const type = channel.slice(0, colonIdx);
  const id = channel.slice(colonIdx + 1);

  if (type === 'workspace') return id === conn.workspaceId;
  if (type === 'user') return id === conn.userId;
  if (type === 'admin') return conn.isSuperAdmin === true;

  // deal/proposal/inbox channels: verify resource belongs to the user's workspace
  if (type === 'deal' || type === 'proposal' || type === 'inbox') {
    if (!conn.workspaceId) return false;
    // Verify resource's workspaceId matches the connection's workspaceId
    const resourceResult = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${conn.workspaceId}`, SK: `${type.toUpperCase()}#${id}` },
        ProjectionExpression: 'workspaceId',
      }),
    );
    // If the resource exists in the workspace partition, it belongs to this workspace
    return !!resourceResult.Item;
  }
  return false;
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}
