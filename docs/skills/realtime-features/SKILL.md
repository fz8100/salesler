---
name: realtime-features
description: Real-time features using API Gateway WebSocket APIs — connection management, channel-based subscriptions, broadcaster Lambda, replay log, client reconnection with exponential backoff. Use this skill whenever the user asks to build, fix, or modify anything live or reactive — pipeline updates appearing instantly, inbox new-email indicators, proposal status changes, notifications, presence, typing indicators, real-time charts, or anything that should "just update" without page refresh. NEVER use Socket.IO, Pusher, Ably, or Server-Sent Events — API Gateway WebSocket only. Trigger this skill even when only the client side changes — channel naming conventions and reconnection logic are easy to get wrong.
---

# Real-Time Features (API Gateway WebSocket)

API Gateway WebSocket APIs + DDB-backed connection registry + EventBridge fan-out. AWS-native, scales to zero.

**Read `project-conventions`, `code-quality-standards`, and `building-backend` first.**

## Critical Reminders

- ✅ API Gateway WebSocket — NOT Socket.IO, Pusher, Ably, SSE
- ✅ Connection state in DDB with 24h TTL
- ✅ EventBridge fans events out → broadcaster Lambda → connected clients
- ✅ Channel format: `<type>:<id>` (`workspace:ws_01...`, `user:usr_01...`, `deal:deal_01...`)
- ✅ Client reconnects with exponential backoff
- ✅ 24h replay log for offline → online catch-up
- ❌ NEVER use long-polling
- ❌ NEVER trust client-supplied subscription targets without server-side authz

## Architecture

```
Client (Next.js, useRealtime hook)
   │
   │ wss://ws.<domain>/?token=<jwt>
   │
   ▼
API Gateway WebSocket API
   │
   ├─ $connect    →  websocket/connect.ts        (verify JWT, store connection)
   ├─ $disconnect →  websocket/disconnect.ts     (cleanup)
   └─ $default    →  websocket/default.ts        (handle client messages: subscribe, ping, etc.)

Domain events (deal.created, email.received, etc.)
   │
   ▼
EventBridge bus
   │
   ▼
websocket/broadcaster.ts
   │
   │ For each interested connection:
   │   API Gateway Management API
   │   PostToConnection
   ▼
Client receives event → updates SWR cache
```

## Channels

| Channel | Format | Subscribers |
|---------|--------|-------------|
| Workspace events | `workspace:<workspaceId>` | All members of that workspace |
| User-specific | `user:<userId>` | Only that user (notifications, brief) |
| Deal-specific | `deal:<dealId>` | Members viewing that deal |
| Proposal viewer | `proposal:<proposalId>` | Members tracking that proposal |
| Admin-wide | `admin` | Superadmins only |

Channels are server-decided per event. Client subscribes; server authorizes.

## $connect Handler

```typescript
// backend/src/lambdas/websocket/connect.ts
import type { APIGatewayProxyWebsocketHandlerV2 } from 'aws-lambda';
import { verifyJwt } from '@/lib/jwt';
import { ddb, TABLE } from '@/lib/ddb';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';

export const handler: APIGatewayProxyWebsocketHandlerV2 = async (event) => {
  try {
    const token = event.queryStringParameters?.token;
    if (!token) return { statusCode: 401, body: 'Missing token' };
    
    const claims = verifyJwt(token);
    const connectionId = event.requestContext.connectionId;
    
    await ddb.send(new PutCommand({
      TableName: TABLE,
      Item: {
        PK: `CONN#${connectionId}`,
        SK: 'METADATA',
        connectionId,
        userId: claims.sub,
        workspaceId: claims.ws,
        isSuperAdmin: claims.sa === true,
        connectedAt: new Date().toISOString(),
        expiresAt: Math.floor(Date.now() / 1000) + 24 * 3600,
      },
    }));
    
    logger.info('WS connected', { connectionId, userId: claims.sub, workspaceId: claims.ws });
    return { statusCode: 200, body: 'Connected' };
  } catch (err) {
    logger.error('WS connect failed', err);
    return { statusCode: 401, body: 'Unauthorized' };
  }
};
```

## $disconnect Handler

```typescript
// backend/src/lambdas/websocket/disconnect.ts
import type { APIGatewayProxyWebsocketHandlerV2 } from 'aws-lambda';
import { ddb, TABLE } from '@/lib/ddb';
import { DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';

export const handler: APIGatewayProxyWebsocketHandlerV2 = async (event) => {
  const connectionId = event.requestContext.connectionId;
  await ddb.send(new DeleteCommand({
    TableName: TABLE,
    Key: { PK: `CONN#${connectionId}`, SK: 'METADATA' },
  }));
  logger.info('WS disconnected', { connectionId });
  return { statusCode: 200, body: 'Disconnected' };
};
```

## $default Handler (Client Messages)

```typescript
// backend/src/lambdas/websocket/default.ts
import type { APIGatewayProxyWebsocketHandlerV2 } from 'aws-lambda';
import { z } from 'zod';
import { ddb, TABLE } from '@/lib/ddb';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { ApiGatewayManagementApiClient, PostToConnectionCommand } from '@aws-sdk/client-apigatewaymanagementapi';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { wsReplayService } from '@/features/realtime/replay.service';

const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ping') }),
  z.object({ type: z.literal('subscribe'), channels: z.array(z.string()).max(20) }),
  z.object({ type: z.literal('unsubscribe'), channels: z.array(z.string()).max(20) }),
  z.object({ type: z.literal('replay'), since: z.string().datetime() }),
]);

const wsClient = new ApiGatewayManagementApiClient({ endpoint: env.WS_API_ENDPOINT });

export const handler: APIGatewayProxyWebsocketHandlerV2 = async (event) => {
  const connectionId = event.requestContext.connectionId;
  
  try {
    const parsed = ClientMessageSchema.parse(JSON.parse(event.body ?? '{}'));
    
    const conn = await ddb.send(new GetCommand({
      TableName: TABLE,
      Key: { PK: `CONN#${connectionId}`, SK: 'METADATA' },
    }));
    if (!conn.Item) return { statusCode: 401, body: 'Unknown connection' };
    
    switch (parsed.type) {
      case 'ping':
        await wsClient.send(new PostToConnectionCommand({
          ConnectionId: connectionId,
          Data: Buffer.from(JSON.stringify({ type: 'pong', timestamp: Date.now() })),
        }));
        break;
      
      case 'subscribe': {
        // Authorize each requested channel against this connection's userId/workspaceId
        const authorized = parsed.channels.filter(channel => isAuthorized(channel, conn.Item!));
        await ddb.send(new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `CONN#${connectionId}`, SK: 'METADATA' },
          UpdateExpression: 'ADD subscribedChannels :ch',
          ExpressionAttributeValues: { ':ch': new Set(authorized) },
        }));
        break;
      }
      
      case 'unsubscribe':
        await ddb.send(new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `CONN#${connectionId}`, SK: 'METADATA' },
          UpdateExpression: 'DELETE subscribedChannels :ch',
          ExpressionAttributeValues: { ':ch': new Set(parsed.channels) },
        }));
        break;
      
      case 'replay':
        await wsReplayService.replay(conn.Item.workspaceId, connectionId, parsed.since);
        break;
    }
    
    return { statusCode: 200, body: 'OK' };
  } catch (err) {
    logger.error('WS default handler failed', err, { connectionId });
    return { statusCode: 400, body: 'Bad request' };
  }
};

function isAuthorized(channel: string, conn: Record<string, unknown>): boolean {
  const [type, id] = channel.split(':');
  if (type === 'workspace') return id === conn.workspaceId;
  if (type === 'user') return id === conn.userId;
  if (type === 'admin') return conn.isSuperAdmin === true;
  // For deal/proposal channels, assume members of the workspace can subscribe; verify on broadcast too
  if (type === 'deal' || type === 'proposal') return Boolean(conn.workspaceId);
  return false;
}
```

## Broadcaster Lambda

EventBridge events → matched connections → PostToConnection.

```typescript
// backend/src/lambdas/websocket/broadcaster.ts
import type { EventBridgeHandler } from 'aws-lambda';
import { ddb, TABLE } from '@/lib/ddb';
import { ScanCommand } from '@aws-sdk/lib-dynamodb';
import { ApiGatewayManagementApiClient, PostToConnectionCommand, GoneException } from '@aws-sdk/client-apigatewaymanagementapi';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { wsReplayService } from '@/features/realtime/replay.service';

const wsClient = new ApiGatewayManagementApiClient({ endpoint: env.WS_API_ENDPOINT });

interface DomainEvent {
  channels: string[];
  payload: { type: string; [k: string]: unknown };
}

export const handler: EventBridgeHandler<string, DomainEvent, void> = async (event) => {
  const { channels, payload } = event.detail;
  
  // Save to replay log
  await wsReplayService.save(channels, payload);
  
  // We use Scan because connections table is small (~hundreds at a time).
  // At scale, replace with a GSI: channel → connectionId.
  const connections = await getConnectionsForChannels(channels);
  
  const message = Buffer.from(JSON.stringify(payload));
  const results = await Promise.allSettled(
    connections.map(async conn => {
      try {
        await wsClient.send(new PostToConnectionCommand({
          ConnectionId: conn.connectionId,
          Data: message,
        }));
      } catch (err) {
        if (err instanceof GoneException) {
          // Stale; remove
          await cleanupStaleConnection(conn.connectionId);
        } else {
          throw err;
        }
      }
    })
  );
  
  const failed = results.filter(r => r.status === 'rejected').length;
  if (failed > 0) {
    logger.warn('Broadcast partial failure', { totalConnections: connections.length, failed, eventType: payload.type });
  }
};

async function getConnectionsForChannels(channels: string[]): Promise<{ connectionId: string }[]> {
  // Iterate connection set; filter by subscribedChannels intersect requested channels.
  // For scale, replace with a Channel→Connection GSI.
  // ...
  return [];
}
```

**Note:** initial implementation uses a small connection table + filter. When connection count exceeds ~5K concurrent, switch to a Channel→Connection GSI.

## Publishing Events (from anywhere in backend)

```typescript
// Trigger from a service
await publishEvent('app.realtime_broadcast', {
  channels: [`workspace:${workspaceId}`, `user:${ownerId}`],
  payload: {
    type: 'deal.stage_changed',
    dealId,
    workspaceId,
    oldStage,
    newStage,
    movedBy: userId,
    timestamp: new Date().toISOString(),
  },
});
```

Configure the broadcaster Lambda to consume `app.realtime_broadcast` events on EventBridge.

## Event Types (Stable Vocabulary)

```typescript
// backend/src/constants/realtimeEvents.ts
export const REALTIME_EVENTS = {
  DEAL_CREATED: 'deal.created',
  DEAL_UPDATED: 'deal.updated',
  DEAL_STAGE_CHANGED: 'deal.stage_changed',
  DEAL_DELETED: 'deal.deleted',
  
  EMAIL_RECEIVED: 'email.received',
  EMAIL_THREAD_UPDATED: 'email.thread_updated',
  
  PROPOSAL_VIEWED: 'proposal.viewed',
  PROPOSAL_SIGNED: 'proposal.signed',
  PROPOSAL_STREAMING: 'proposal.streaming',
  PROPOSAL_COMPLETED: 'proposal.completed',
  
  NOTIFICATION_CREATED: 'notification.created',
  
  AI_GENERATION_PROGRESS: 'ai.generation_progress',
  AI_GENERATION_DONE: 'ai.generation_done',
} as const;
```

## Replay Log (24h TTL)

For offline → online catch-up:

```typescript
// backend/src/features/realtime/replay.service.ts
import { ddb, TABLE } from '@/lib/ddb';
import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ulid } from 'ulid';

export const wsReplayService = {
  async save(channels: string[], payload: { type: string; [k: string]: unknown }): Promise<void> {
    const messageId = ulid();
    const ttl = Math.floor(Date.now() / 1000) + 24 * 3600;
    
    await Promise.all(channels.map(channel =>
      ddb.send(new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS_EVENTS#${channel}`,
          SK: messageId,
          payload,
          createdAt: new Date().toISOString(),
          expiresAt: ttl,
        },
      }))
    ));
  },
  
  async replay(workspaceId: string, connectionId: string, since: string): Promise<void> {
    // Query the WS_EVENTS for this workspace channel since `since`
    // PostToConnection each one (in order)
    // ...
  },
};
```

## Client: useRealtime Hook

```tsx
// frontend/src/hooks/useRealtime.ts
'use client';
import { useEffect, useRef } from 'react';
import { env } from '@/lib/env';
import { getAccessToken, refreshAccessToken } from '@/lib/authClient';
import { logger } from '@/lib/logger';

interface RealtimeMessage {
  type: string;
  [key: string]: unknown;
}

export function useRealtime(channels: string | string[], handler: (msg: RealtimeMessage) => void): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  
  useEffect(() => {
    const channelList = Array.isArray(channels) ? channels : [channels];
    let ws: WebSocket | null = null;
    let reconnectAttempt = 0;
    let pingInterval: ReturnType<typeof setInterval> | null = null;
    let disposed = false;
    
    const lastSeenAt = sessionStorage.getItem('ws:lastSeenAt');
    
    const connect = async () => {
      if (disposed) return;
      
      let token = getAccessToken();
      if (!token) token = await refreshAccessToken();
      if (!token) return;
      
      ws = new WebSocket(`${env.NEXT_PUBLIC_WS_URL}?token=${token}`);
      
      ws.onopen = () => {
        logger.debug('WS open');
        reconnectAttempt = 0;
        ws?.send(JSON.stringify({ type: 'subscribe', channels: channelList }));
        if (lastSeenAt) ws?.send(JSON.stringify({ type: 'replay', since: lastSeenAt }));
        
        pingInterval = setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 30_000);
      };
      
      ws.onmessage = (e) => {
        try {
          const msg = JSON.parse(e.data);
          sessionStorage.setItem('ws:lastSeenAt', new Date().toISOString());
          handlerRef.current(msg);
        } catch (err) {
          logger.warn('WS message parse failed', { err });
        }
      };
      
      ws.onerror = () => logger.debug('WS error');
      
      ws.onclose = () => {
        if (pingInterval) clearInterval(pingInterval);
        if (disposed) return;
        
        const delay = Math.min(1000 * Math.pow(2, reconnectAttempt), 30_000) + Math.random() * 1000;
        reconnectAttempt++;
        logger.debug('WS reconnecting', { delayMs: delay, attempt: reconnectAttempt });
        setTimeout(connect, delay);
      };
    };
    
    connect();
    
    return () => {
      disposed = true;
      if (pingInterval) clearInterval(pingInterval);
      ws?.close();
    };
  }, [channels.toString(), handlerRef]);
}
```

## Integration with SWR

```tsx
'use client';
import useSWR from 'swr';
import { apiClient } from '@/lib/apiClient';
import { useRealtime } from '@/hooks/useRealtime';
import { getUser } from '@/lib/authClient';

export default function PipelineView() {
  const { data, mutate } = useSWR('/deals', apiClient.get);
  const user = getUser();
  
  useRealtime(`workspace:${user?.workspaceId}`, (msg) => {
    if (msg.type === 'deal.stage_changed' || msg.type === 'deal.created' || msg.type === 'deal.updated' || msg.type === 'deal.deleted') {
      mutate();
    }
  });
  
  // render
}
```

## Connection State UI

Show user when offline / reconnecting:

```tsx
'use client';
import { useEffect, useState } from 'react';
import Typography from '@/components/Typography';

export default function ConnectionStatus() {
  const [online, setOnline] = useState(true);
  
  useEffect(() => {
    const setT = () => setOnline(true);
    const setF = () => setOnline(false);
    window.addEventListener('online', setT);
    window.addEventListener('offline', setF);
    return () => {
      window.removeEventListener('online', setT);
      window.removeEventListener('offline', setF);
    };
  }, []);
  
  if (online) return null;
  
  return (
    <aside role="status" aria-live="polite" className="fixed bottom-4 right-4 bg-amber-100 border border-amber-300 px-3 py-2 rounded">
      <Typography variant="caption">Reconnecting…</Typography>
    </aside>
  );
}
```

## Authorization Patterns

**Server is the truth.** Never trust client subscription targets.

- `workspace:X` → must match connection's `workspaceId`
- `user:X` → must match connection's `userId`
- `admin` → must have `isSuperAdmin: true`
- Per-entity channels (`deal:X`, `proposal:X`) → verify on broadcast: does this user belong to that deal's workspace?

## Cost & Scale

- API Gateway WebSocket: $1/M messages, $0.25/M connection-minutes
- Lambda: cheap; broadcaster runs in milliseconds
- Estimate at 100 users: <$5/mo

Connection state queries are the bottleneck. At >5K concurrent connections, add a `Channel#<ch>` → `CONN#<id>` GSI to query connections by channel directly.

## Common Drift Points

- **Long-polling / SSE fallback** — not needed; WS works on all modern browsers
- **Storing connection state in memory** — Lambdas don't share memory; must be DDB
- **No replay on reconnect** — users see stale state after offline
- **No exponential backoff** — reconnect storms server
- **Trusting client subscription requests** — server must authorize
- **Stale connections not cleaned up** — broadcaster gets `GoneException`; clean up there
- **Broadcasting before persisting** — race: client gets event, refetches, sees stale data. Persist first, then broadcast.
- **Sending huge payloads over WS** — keep messages <16KB; send IDs, let client refetch
- **No auth on $connect** — anyone can connect; verify JWT in `$connect`
