# Feature 27: Real-time WebSocket Architecture

## Overview

Real-time updates across the app via AWS API Gateway WebSocket APIs. Powers live pipeline updates, notifications, team member presence, collaborative editing, and proposal viewer events. Single WebSocket connection per client, multiplexed across channels (workspace, deal, proposal).

## Goals

- **Primary:** Sub-2-second update propagation for any data change
- **Secondary:** Reliable connection (auto-reconnect, message replay on reconnect)
- **Tertiary:** Cost-effective at scale (Lambda + DDB only, no always-on servers)

## Why API Gateway WebSocket (not Socket.IO, Pusher, Ably)

- **Cost:** $1/million connection-minutes + $1/million messages (vs. Pusher $49/mo for 100 connections)
- **Serverless:** Scales to zero, fits Lambda architecture
- **AWS-native:** Integrates with existing Lambda/DDB/EventBridge stack
- **Connection lifecycle hooks:** $connect, $disconnect, $default routes
- **No vendor lock-in beyond AWS (already locked in)**

## User Stories

**As a user:**
- I want my pipeline to update when a teammate moves a deal (no refresh)
- I want notifications to appear instantly when an email arrives
- I want to see "Sarah is viewing this deal" presence indicator
- I want my changes to sync across my tabs/devices in real-time

**As a system:**
- Reconnect automatically when network drops
- Recover missed messages on reconnect
- Scale to 10K+ concurrent connections per workspace (future)

## Architecture

```
                   ┌──────────────────┐
                   │  Browser Client  │
                   │  (Next.js + WS)  │
                   └────────┬─────────┘
                            │
                            │ WSS connection
                            │
                   ┌────────▼─────────┐
                   │  API Gateway     │
                   │  WebSocket API   │
                   └────────┬─────────┘
                            │
              ┌─────────────┼─────────────┐
              │             │             │
       ┌──────▼─────┐ ┌─────▼─────┐ ┌────▼──────┐
       │ $connect   │ │ $disconnect│ │ $default │
       │   Lambda   │ │   Lambda   │ │  Lambda  │
       └──────┬─────┘ └─────┬─────┘ └────┬─────┘
              │             │             │
              └─────────────┼─────────────┘
                            │
                   ┌────────▼─────────┐
                   │   DynamoDB       │
                   │  (Connections)   │
                   └──────────────────┘
                            
                   ┌──────────────────┐
                   │  EventBridge     │
                   │  (Domain Events) │
                   └────────┬─────────┘
                            │
                   ┌────────▼─────────┐
                   │  Broadcaster     │
                   │     Lambda       │
                   └────────┬─────────┘
                            │
                   ┌────────▼─────────┐
                   │  PostToConnection│
                   │  (API Gateway    │
                   │   Management API)│
                   └──────────────────┘
```

## Detailed Behavior

### Connection Lifecycle

**1. Client connects:**
- Browser opens WebSocket to `wss://ws.product.com`
- Query parameter: `?token=<JWT>` (signed access token)
- API Gateway → $connect Lambda

**2. $connect Lambda:**
- Verify JWT signature + expiry
- Extract `userId` and `workspaceId` from token
- Store connection record in DynamoDB:
  - PK: `CONN#<connectionId>`
  - Attributes: `userId`, `workspaceId`, `connectedAt`, `tier`
- Add connection to subscription indexes:
  - PK: `SUB#USER#<userId>`, SK: `CONN#<connectionId>`
  - PK: `SUB#WS#<workspaceId>`, SK: `CONN#<connectionId>`
- Return 200 → connection established

**3. Client sends subscribe message:**
```json
{
  "action": "subscribe",
  "channel": "deal:deal_abc123"
}
```

**4. $default Lambda processes:**
- Add subscription: PK: `SUB#DEAL#<dealId>`, SK: `CONN#<connectionId>`
- Send ack: `{ "type": "subscribed", "channel": "deal:deal_abc123" }`

**5. Client unsubscribes or disconnects:**
- $disconnect Lambda cleans up all subscription records
- Connection record deleted

### Subscription Channels

| Channel | Purpose | Subscribed by |
|---------|---------|---------------|
| `user:<userId>` | Personal notifications | Auto-subscribed on connect |
| `workspace:<workspaceId>` | Team activity, pipeline changes | Auto-subscribed on connect |
| `deal:<dealId>` | Deal-specific updates (timeline, edits) | When viewing deal detail page |
| `proposal:<proposalId>` | Proposal viewer events (real-time signing) | When viewing proposal |
| `inbox:<workspaceId>` | Email arrivals | When on inbox page |

**Auto-subscriptions** happen on $connect; **manual subscriptions** via subscribe messages.

### Broadcasting Events

**1. Domain event published to EventBridge:**
```json
{
  "source": "app.pipeline",
  "detail-type": "deal.stage_changed",
  "detail": {
    "dealId": "deal_abc",
    "workspaceId": "ws_xyz",
    "oldStage": "Discovery",
    "newStage": "Proposal",
    "changedBy": "usr_123"
  }
}
```

**2. Broadcaster Lambda subscribed to EventBridge:**
- Determines target channel(s): `workspace:ws_xyz`, `deal:deal_abc`
- Queries DDB: connections subscribed to those channels
- For each connection, sends via PostToConnection API:
```json
{
  "type": "deal.stage_changed",
  "channel": "workspace:ws_xyz",
  "data": {
    "dealId": "deal_abc",
    "oldStage": "Discovery",
    "newStage": "Proposal",
    "changedBy": { "userId": "usr_123", "name": "John" }
  },
  "timestamp": "2026-05-24T12:00:00Z",
  "messageId": "msg_xyz"
}
```

**3. Stale connection cleanup:**
- If PostToConnection returns 410 Gone: connection dropped
- Delete connection records + subscriptions

### Message Types (Server → Client)

| Type | Trigger | Payload |
|------|---------|---------|
| `notification.new` | Notification created | Full notification object |
| `deal.created` | New deal added | Deal object |
| `deal.updated` | Deal field changed | Deal diff |
| `deal.stage_changed` | Stage move | Old/new stage |
| `deal.deleted` | Deal removed | dealId |
| `email.received` | New email arrives | Email object |
| `proposal.viewed` | Public proposal opened | viewerInfo, timestamp |
| `proposal.signed` | Public proposal signed | signature, timestamp |
| `member.joined` | New workspace member | Member object |
| `member.removed` | Member removed | userId |
| `presence.update` | User active on entity | userId, entityType, entityId |
| `voice.transcribed` | Voice memo done | memoId, transcript |
| `ai.brief.ready` | Daily brief generated | briefId |
| `ping` | Keep-alive (every 30s) | timestamp |

### Message Types (Client → Server)

| Action | Purpose | Payload |
|--------|---------|---------|
| `subscribe` | Listen to channel | `{ channel: "deal:abc" }` |
| `unsubscribe` | Stop listening | `{ channel: "deal:abc" }` |
| `presence` | Update activity | `{ entityType, entityId }` |
| `pong` | Response to ping | `{ timestamp }` |

### Auto-Reconnect Logic (Client)

```typescript
class RealtimeClient {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private lastMessageId: string | null = null;
  
  connect() {
    const url = `wss://ws.product.com?token=${getAccessToken()}&since=${this.lastMessageId || ''}`;
    this.ws = new WebSocket(url);
    
    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.resubscribeAll();
    };
    
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      this.lastMessageId = msg.messageId;
      this.dispatch(msg);
    };
    
    this.ws.onclose = (event) => {
      if (event.code === 1000) return; // intentional close
      this.scheduleReconnect();
    };
    
    this.ws.onerror = () => {
      this.scheduleReconnect();
    };
  }
  
  scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.notifyDegradedMode();
      return;
    }
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30000);
    this.reconnectAttempts++;
    setTimeout(() => this.connect(), delay);
  }
}
```

### Missed Message Replay

**On reconnect:**
- Client sends `since=<lastMessageId>` in connection URL
- $connect Lambda queries event log: PK `WS_EVENTS#<workspaceId>`, SK `>= <lastMessageId>`
- Replays missed messages to client
- Limit: 100 messages max (if more, send `replay.incomplete` → client should full-refresh)

**Event log retention:** 24 hours in DynamoDB (cost-controlled), TTL auto-cleanup.

### Presence (Who's Online)

**Optional v1 feature, simplified:**

- Each connection's `userId` + `workspaceId` → presence
- "Online" = has active WebSocket connection
- Workspace members list shows green dot for online users
- Updated every 30 seconds via ping/pong

**Entity-level presence (v1.5+):**
- "Sarah is viewing this deal"
- Sent when user navigates to entity detail page
- Cleared on navigation away

## Acceptance Criteria

### Connection
- [ ] Client connects with valid JWT → 200, connection established
- [ ] Invalid JWT → 401, connection refused
- [ ] Expired JWT → 401, prompt token refresh
- [ ] Auto-subscribe to `user:<userId>` and `workspace:<workspaceId>` on connect
- [ ] Connection record stored in DynamoDB with TTL (24h max)

### Messaging
- [ ] Server-side event triggers broadcast within 1 second
- [ ] Client receives message within 2 seconds of event
- [ ] Subscribe to additional channels works (e.g., deal detail)
- [ ] Unsubscribe removes channel from listener
- [ ] Messages have monotonic `messageId` (for replay)

### Reconnect
- [ ] Network drop → auto-reconnect with exponential backoff
- [ ] Max 10 attempts, then "degraded mode" UI banner
- [ ] On reconnect: replay missed messages (last 24h, max 100)
- [ ] >100 missed: client triggers full data refresh
- [ ] Existing subscriptions re-established after reconnect

### Cleanup
- [ ] $disconnect Lambda cleans up all subscription records
- [ ] PostToConnection 410 Gone → delete stale connection
- [ ] Connection records expire via TTL (24h)
- [ ] Workspace deletion: all connections for workspace closed

### Performance
- [ ] Connection setup: <500ms
- [ ] Message delivery: p95 <2 seconds
- [ ] Reconnect: <3 seconds typical
- [ ] Memory: client <5MB per connection

### Security
- [ ] JWT verified on $connect (signature + expiry)
- [ ] $default handler verifies user can subscribe to requested channel (e.g., can't subscribe to other workspaces)
- [ ] No PII in connection URL (token only)
- [ ] WSS only (no plaintext WS)

## Configuration

### API Gateway Routes

| Route | Lambda | Purpose |
|-------|--------|---------|
| `$connect` | connectHandler | Auth + register connection |
| `$disconnect` | disconnectHandler | Cleanup |
| `$default` | messageHandler | Process client messages (subscribe, etc.) |

### Environment Variables (Lambda)

- `WS_API_ENDPOINT`: `https://<api-id>.execute-api.<region>.amazonaws.com/prod`
- `JWT_PUBLIC_KEY`: For token verification
- `DDB_TABLE`: Main app table
- `EVENT_LOG_TTL_HOURS`: 24

### DynamoDB Capacity

- On-demand (BillingMode: PAY_PER_REQUEST)
- Connection table: ~1K reads/sec, 500 writes/sec at peak
- Event log: ~500 writes/sec at peak

## Edge Cases

**1. JWT expires mid-connection:**
- Server detects on next message (verify token in message handler)
- Send `auth.expired` message → client refreshes token + reconnects with new token

**2. Multiple tabs:**
- Each tab = separate connection
- Each receives broadcasts independently
- Echo prevention: client tags own actions with `clientId`, server includes in broadcast, client filters own clientId

**3. Workspace switch:**
- Old workspace subscription removed
- New workspace subscription added
- Or: client closes + reopens connection with new JWT (workspaceId in token)

**4. Server downtime:**
- Client retries with backoff
- No message loss (events stored in EventBridge + DDB event log)
- On recovery: replay since last messageId

**5. PostToConnection slow (rate limited):**
- API Gateway has limits: ~10K msgs/sec per WebSocket API
- For large broadcasts: batch via SQS → parallel Lambda fan-out

**6. Subscriber not in workspace (security):**
- Validate on subscribe: `connectionData.workspaceId === channelWorkspaceId`
- Reject with `error.unauthorized`

**7. Connection count limits:**
- API Gateway: 500K concurrent per account (soft limit, raise as needed)
- Per workspace: no hard limit in v1, monitor

## Testing Steps

### Happy Path: Pipeline Real-Time Update
1. Open 2 browser tabs of same workspace
2. Tab A: move deal from "Discovery" to "Proposal" stage
3. ✅ Tab B: card visually moves to new column within 2 seconds (no refresh)

### Happy Path: Notification
1. Open app in browser
2. From another machine, send email to a prospect address (deal exists)
3. ✅ Within 30 seconds, bell icon shows +1 + toast appears

### Happy Path: Reconnect
1. Open app, observe connected indicator
2. Disable network (DevTools → Offline)
3. ✅ "Reconnecting..." banner appears
4. Re-enable network
5. ✅ Banner clears, connection restored within 3 seconds

### Edge: Missed Messages
1. Open tab A
2. Disable network on tab A
3. From tab B (different browser), update 3 deals
4. Re-enable network on tab A
5. ✅ Tab A receives 3 missed events on reconnect, UI updates

### Edge: Auth Expiry
1. Connect with token expiring in 1 minute
2. Wait 60+ seconds
3. Server detects expired token
4. ✅ Client receives `auth.expired`, refreshes token, reconnects

### Edge: Unauthorized Subscribe
1. Connect to workspace_A
2. Send subscribe to `deal:<deal_in_workspace_B>`
3. ✅ Server rejects with `error.unauthorized`, no subscription created

### Load Test
1. Simulate 1000 concurrent connections in workspace
2. Broadcast 1 event
3. ✅ All 1000 receive within 5 seconds (p95)
4. Cost: <$0.01 per 1M messages

## Performance Targets

- **Connection setup:** <500ms (p95)
- **Message delivery:** <2 seconds end-to-end (p95)
- **Reconnect latency:** <3 seconds (p95)
- **Broadcast fan-out:** 10K connections per workspace within 5 seconds
- **Cost:** <$0.10 per active user per month

## Out of Scope (v2+)

- Native mobile WebSocket clients (iOS/Android) — v3+
- WebRTC for peer-to-peer (video/voice in app) — v3+
- Operational Transform / CRDT for true collaborative editing — v2
- Cross-region WebSocket federation — v3+
- Pub/sub from external services (webhooks → WebSocket) — v2
- Per-message ACK protocol (guaranteed delivery) — v2 (rely on replay for now)
- WebSocket compression — v1.5 (permessage-deflate)

## Notes

- **Heartbeat interval:** 30s server → client ping; client must pong within 10s or connection closed
- **Max message size:** 32KB (API Gateway limit); for larger payloads, send notification with URL to fetch full data
- **Cost monitoring:** CloudWatch alert if WebSocket spend >$100/day (early signal of bug or abuse)
- **Connection state:** authoritative in DynamoDB, not Lambda memory
- **Frontend library:** native WebSocket API (no Socket.IO dependency); reconnect logic in custom hook
- **EventBridge → Broadcaster:** event types must include `workspaceId` for routing
- **Local development:** use serverless-offline or LocalStack for WebSocket emulation
- **Reuse Opsler:** WebSocket connect/disconnect handlers, EventBridge broadcaster patterns (already in production)
