import { verifyJwt } from '@/lib/jwt';
import { ddb, TABLE } from '@/lib/ddb';
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';
import type { APIGatewayProxyResult } from 'aws-lambda';

// $connect events include queryStringParameters at runtime even though the
// generic WebSocket handler type doesn't declare it.
interface WebSocketConnectEvent {
  requestContext: { connectionId: string; routeKey: string };
  queryStringParameters?: Record<string, string> | null;
}

type WebSocketResult = APIGatewayProxyResult;

// M-44: Reduced from 24h to 2h. DynamoDB TTL will auto-clean stale connections.
// TODO: Implement periodic token re-validation via $default handler heartbeat
// to revoke sessions mid-connection (e.g., password change, account lockout).
const CONNECTION_TTL_HOURS = 2;

export const handler = async (event: WebSocketConnectEvent): Promise<WebSocketResult> => {
  try {
    // Accept token from query param (legacy) or allow unauthenticated connect
    // for clients that send token as first message. The default handler will
    // verify the auth message for message-based auth.
    const token = event.queryStringParameters?.token;
    if (!token) {
      // Allow connection without token — client must send auth message first.
      // Store a temporary unauthenticated connection record.
      const connectionId = event.requestContext.connectionId;
      const expiresAt = Math.floor(Date.now() / 1000) + 30; // 30s to authenticate
      await ddb.send(new TransactWriteCommand({
        TransactItems: [{
          Put: {
            TableName: TABLE,
            Item: {
              PK: `CONN#${connectionId}`,
              SK: 'META',
              connectionId,
              authenticated: false,
              expiresAt,
            },
          },
        }],
      }));
      return { statusCode: 200, body: 'Connected - awaiting auth' };
    }

    const claims = verifyJwt(token);
    const connectionId = event.requestContext.connectionId;
    const now = new Date().toISOString();
    const expiresAt = Math.floor(Date.now() / 1000) + CONNECTION_TTL_HOURS * 3600;

    // Auto-subscribe channels
    const autoChannels = [
      `workspace:${claims.ws}`,
      `user:${claims.sub}`,
    ];

    // Store connection metadata + auto-subscription records (bidirectional pointers)
    const transactItems = [
      // Main connection record
      {
        Put: {
          TableName: TABLE,
          Item: {
            PK: `CONN#${connectionId}`,
            SK: 'META',
            connectionId,
            userId: claims.sub,
            workspaceId: claims.ws,
            isSuperAdmin: claims.sa === true,
            connectedAt: now,
            expiresAt,
          },
        },
      },
      // Forward pointers: CONN#<connId>/CHANSUB#<channel> (for disconnect cleanup)
      ...autoChannels.map((channel) => ({
        Put: {
          TableName: TABLE,
          Item: {
            PK: `CONN#${connectionId}`,
            SK: `CHANSUB#${channel}`,
            connectionId,
            channel,
            workspaceId: claims.ws,
            expiresAt,
          },
        },
      })),
      // Reverse pointers: CHANSUB#<channel>/CONN#<connId> (for broadcaster queries)
      ...autoChannels.map((channel) => ({
        Put: {
          TableName: TABLE,
          Item: {
            PK: `CHANSUB#${channel}`,
            SK: `CONN#${connectionId}`,
            connectionId,
            workspaceId: claims.ws,
            expiresAt,
          },
        },
      })),
    ];

    // TransactWriteItems supports up to 100 items; we have 1 + 2*2 = 5 here
    await ddb.send(new TransactWriteCommand({ TransactItems: transactItems }));

    logger.info('WS connected', {
      connectionId,
      userId: claims.sub,
      workspaceId: claims.ws,
      channels: autoChannels,
    });

    return { statusCode: 200, body: 'Connected' };
  } catch (err) {
    logger.error('WS connect failed', err);
    return { statusCode: 401, body: 'Unauthorized' };
  }
};
