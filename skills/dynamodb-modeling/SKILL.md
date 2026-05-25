---
name: dynamodb-modeling
description: DynamoDB single-table design patterns — strictly NO scans, all access via PK/SK or GSI, optimized for scale. Use this skill whenever the user asks to add a new entity, design a query, modify schema, fix a performance issue, add a GSI, write any DynamoDB code (get/put/query/update/delete/transaction/batch), model relationships, or anything touching the data layer. Trigger this skill before creating any new table item type or access pattern. Single-table design is unfamiliar to most developers — read this carefully and do not default to multi-table thinking.
---

# DynamoDB Single-Table Design

**One table for the entire app. Zero scans. Every query goes through PK/SK or a GSI.**

**Read `project-conventions`, `code-quality-standards`, and `building-backend` first.**

## Why Single-Table + No Scans

- **Performance:** related items co-located (single query returns deal + activities)
- **Cost:** PAY_PER_REQUEST scales to zero; scans cost the same as reading the whole table
- **Consistency:** transactions span "tables" without distributed coordination
- **Predictable latency:** every query targets a known partition

The mental model: **DynamoDB is not a relational database.** Stop thinking in tables and joins. Think in access patterns.

## The Process: Access Patterns First, Schema Second

**Never start by listing entity fields.** Start by listing how the app queries the data.

For `Deal`:
1. Get deal by ID (workspace-scoped)
2. List deals in a workspace (paginated, optional stage filter)
3. List deals by stage (kanban view)
4. List deals expected to close in date range
5. List deals owned by a specific user
6. Search deals by name/company

THEN design keys to satisfy these patterns.

## Table Schema

**Single table: `<app>-main-<stage>`**

- **PK** (partition key): String
- **SK** (sort key): String
- **GSI1PK, GSI1SK … GSI10PK, GSI10SK**: alternate access patterns (sparse)
- **TTL attribute**: `expiresAt` (epoch seconds, optional per item)
- **DDB Streams**: enabled for change capture (notifications, real-time, search indexing)

**Billing:** PAY_PER_REQUEST (on-demand). Cost-effective up to ~1M requests/day.

## PK Patterns by Entity Type

| Entity | PK | SK |
|--------|-----|-----|
| User | `USER#<userId>` | `PROFILE` |
| User's workspace memberships | `USER#<userId>` | `WS#<workspaceId>` |
| Workspace metadata | `WS#<workspaceId>` | `METADATA` |
| Workspace member | `WS#<workspaceId>` | `MEMBER#<userId>` |
| Workspace subscription | `WS#<workspaceId>` | `SUBSCRIPTION` |
| Workspace setting | `WS#<workspaceId>` | `SETTING#<key>` |
| Deal | `WS#<workspaceId>` | `DEAL#<dealId>` |
| Deal activity | `WS#<workspaceId>` | `DEAL#<dealId>#ACTIVITY#<reverseTs>` |
| Contact | `WS#<workspaceId>` | `CONTACT#<contactId>` |
| Company | `WS#<workspaceId>` | `COMPANY#<companyId>` |
| Proposal | `WS#<workspaceId>` | `PROPOSAL#<proposalId>` |
| Email | `WS#<workspaceId>` | `EMAIL#<emailId>` |
| Audit log | `WS#<workspaceId>#AUDIT` | `<reverseTs>#<auditId>` |
| Notification (user) | `USER#<userId>` | `NOTIF#<reverseTs>#<notifId>` |
| Session | `USER#<userId>` | `SESSION#<sessionId>` |
| Invite | `WS#<workspaceId>` | `INVITE#<inviteId>` |
| WS Connection | `CONN#<connectionId>` | `METADATA` |
| Rate limit | `RATELIMIT#<key>` | `COUNTER` |
| Idempotency | `IDEMPOTENCY#<key>` | `RESULT` |
| Webhook event | `WEBHOOK_EVENT#<eventId>` | `METADATA` |
| AI usage (monthly) | `WS#<workspaceId>` | `AI_USAGE#<YYYY-MM>` |
| WS events log (replay) | `WS_EVENTS#<workspaceId>` | `<messageId>` (TTL 24h) |

### Superadmin

**No DDB item type.** The set of superadmin user IDs lives in `env.SUPERADMIN_USER_IDS` (comma-separated, set as Lambda env var via GH Actions). Source of truth. User records also carry `isSuperAdmin: boolean` for fast access in queries, but env var wins.

### Feature Flags (DEFERRED)

Not built in v1. When needed (kill switch, beta rollout), add:
- `PK: FEATURE_FLAGS`, `SK: GLOBAL` for global flags
- `PK: WS#<workspaceId>`, `SK: FEATURE_FLAG#<name>` for per-workspace

## Key Principles

1. **PK groups related items.** All of a workspace's data shares `WS#<workspaceId>` — one query returns everything.
2. **SK encodes hierarchy and sort.** `DEAL#<id>` for the deal; `DEAL#<id>#ACTIVITY#<ts>` for activities under it.
3. **Avoid hot partitions.** Never put global counters under one PK. Always scope by workspace or user.
4. **IDs are ULIDs** (sortable timestamps): `deal_01H8X3V...`. Use `ulid` package.

## GSI Allocation (10 GSIs reserved)

| GSI | PK / SK | Used for |
|-----|---------|----------|
| GSI1 | `USER#<userId>` / `WS#<workspaceId>` | "My workspaces" — list user's memberships |
| GSI2 | `INVITE_TOKEN#<tokenHash>` / `WS#<workspaceId>` | Accept invite by token |
| GSI3 | `DODO_CUSTOMER#<customerId>` / `WS#<workspaceId>` | Webhook → workspace lookup |
| GSI4 | `DODO_SUBSCRIPTION#<subId>` / `WS#<workspaceId>` | Webhook → workspace lookup |
| GSI5 | `EMAIL#<emailLowercase>` / `PROFILE` | User lookup by email (login) |
| GSI6 | `USER#<userId>` / `UNREAD#<reverseTs>` | Unread notification feed |
| GSI7 | `REFRESH#<hash>` / `SESSION#<sessionId>` | Refresh token → session lookup |
| GSI8 | `WS#<workspaceId>` / `AUDIT_TYPE#<type>#<ts>` | Audit log by event type |
| GSI9 | `WS#<workspaceId>` / `AUDIT_ENTITY#<type>#<id>#<ts>` | Entity history |
| GSI10 | `WS#<workspaceId>` / `DEAL_STAGE#<stage>#<value>` | Pipeline by stage, sorted by value |

**GSI rules:**
- Don't add a GSI without a clear access pattern — each costs storage + writes
- GSIs are eventually consistent — don't read-your-writes from GSI immediately
- Sparse: only items with the GSI key get indexed; saves cost
- Overload: same GSI can serve multiple entity types via overloaded PK/SK

## Query Patterns

All examples assume `import { ddb, TABLE } from '@/lib/ddb';` and use AWS SDK v3 commands.

### Get one item

```typescript
import { GetCommand } from '@aws-sdk/lib-dynamodb';

const result = await ddb.send(new GetCommand({
  TableName: TABLE,
  Key: { PK: `WS#${workspaceId}`, SK: `DEAL#${dealId}` },
}));

if (!result.Item) throw new NotFoundError('Deal not found');
return result.Item as Deal;
```

### List items by SK prefix

```typescript
import { QueryCommand } from '@aws-sdk/lib-dynamodb';

const result = await ddb.send(new QueryCommand({
  TableName: TABLE,
  KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
  ExpressionAttributeValues: {
    ':pk': `WS#${workspaceId}`,
    ':prefix': 'DEAL#',
  },
  Limit: 50,
  ExclusiveStartKey: cursor ? decodeCursor(cursor) : undefined,
}));
```

### Query via GSI

```typescript
const result = await ddb.send(new QueryCommand({
  TableName: TABLE,
  IndexName: 'GSI5',
  KeyConditionExpression: 'GSI5PK = :pk',
  ExpressionAttributeValues: { ':pk': `EMAIL#${email.toLowerCase()}` },
  Limit: 1,
}));
```

### Filter post-query (use sparingly)

DDB filters happen after read — same cost as no filter. If you filter often by a field, add a GSI.

```typescript
const result = await ddb.send(new QueryCommand({
  TableName: TABLE,
  KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
  FilterExpression: '#status = :open',
  ExpressionAttributeNames: { '#status': 'status' },
  ExpressionAttributeValues: { ':pk': `WS#${workspaceId}`, ':prefix': 'DEAL#', ':open': 'open' },
}));
```

### Update

```typescript
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';

await ddb.send(new UpdateCommand({
  TableName: TABLE,
  Key: { PK: `WS#${workspaceId}`, SK: `DEAL#${dealId}` },
  UpdateExpression: 'SET #stage = :stage, updatedAt = :now',
  ExpressionAttributeNames: { '#stage': 'stage' },
  ExpressionAttributeValues: { ':stage': newStage, ':now': new Date().toISOString() },
  ConditionExpression: 'attribute_exists(PK)',
  ReturnValues: 'ALL_NEW',
}));
```

### Delete

```typescript
import { DeleteCommand } from '@aws-sdk/lib-dynamodb';

await ddb.send(new DeleteCommand({
  TableName: TABLE,
  Key: { PK: `WS#${workspaceId}`, SK: `DEAL#${dealId}` },
  ConditionExpression: 'attribute_exists(PK)',
}));
```

### Transactions (ACID across items)

```typescript
import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';

await ddb.send(new TransactWriteCommand({
  TransactItems: [
    {
      Update: {
        TableName: TABLE,
        Key: { PK: `WS#${ws}`, SK: `DEAL#${dealId}` },
        UpdateExpression: 'SET #status = :won, closedAt = :now',
        ExpressionAttributeNames: { '#status': 'status' },
        ExpressionAttributeValues: { ':won': 'won', ':now': now },
      },
    },
    {
      Put: {
        TableName: TABLE,
        Item: {
          PK: `WS#${ws}`,
          SK: `DEAL#${dealId}#ACTIVITY#${reverseTs(now)}`,
          type: 'stage_changed',
          newStage: 'Won',
          userId: ctx.userId,
        },
      },
    },
  ],
}));
```

Transactions cost 2x normal writes. Use only when atomicity is required.

### Batch writes

Up to 25 items per call:
```typescript
import { BatchWriteCommand } from '@aws-sdk/lib-dynamodb';

await ddb.send(new BatchWriteCommand({
  RequestItems: {
    [TABLE]: items.map(Item => ({ PutRequest: { Item } })),
  },
}));
```

**Always handle `UnprocessedItems` in response** — retry those.

## Pagination

Cursor-based via base64-encoded `LastEvaluatedKey`:

```typescript
// backend/src/lib/cursor.ts
export function encodeCursor(key: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(key)).toString('base64url');
}

export function decodeCursor(cursor: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(cursor, 'base64url').toString());
}
```

Repository pattern:
```typescript
async listByWorkspace(workspaceId: string, opts: { cursor?: string; limit?: number }) {
  const result = await ddb.send(new QueryCommand({
    TableName: TABLE,
    KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
    ExpressionAttributeValues: { ':pk': `WS#${workspaceId}`, ':prefix': 'DEAL#' },
    Limit: opts.limit ?? 50,
    ExclusiveStartKey: opts.cursor ? decodeCursor(opts.cursor) : undefined,
  }));
  
  return {
    items: (result.Items ?? []) as Deal[],
    nextCursor: result.LastEvaluatedKey ? encodeCursor(result.LastEvaluatedKey) : null,
  };
}
```

## TTL Items

Set `expiresAt` (epoch seconds) on auto-expiring items:

| Item type | TTL |
|-----------|-----|
| Refresh tokens (sessions) | 30 days |
| WS connections | 24 hours (refresh on activity) |
| Rate limit counters | 15 min |
| Idempotency keys | 24 hours |
| Webhook events | 30 days |
| WS event replay log | 24 hours |
| Audit logs | 7d (free), 30d (solo/pro), 365d (team) |
| Invites | 7 days |

**DDB TTL cleanup is not immediate** — items may persist up to 48 hours after expiry. Always check `expiresAt` in code; don't rely on TTL for correctness.

## Search (v1)

Full-text search isn't a DDB strength. v1 approach: denormalize searchable text into `_search` field, use `contains()` filter.

```typescript
const result = await ddb.send(new QueryCommand({
  TableName: TABLE,
  KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
  FilterExpression: 'contains(#search, :q1)',
  ExpressionAttributeNames: { '#search': '_search' },
  ExpressionAttributeValues: { ':pk': `WS#${ws}`, ':prefix': 'DEAL#', ':q1': 'acme' },
}));
```

Works up to ~5K items per workspace. Beyond that, migrate to OpenSearch (v2).

Set `_search` on every write:
```typescript
_search: `${deal.name} ${deal.companyName ?? ''} ${deal.contactName ?? ''}`.toLowerCase()
```

## Common Patterns

### Get entity + all related items in one query

```typescript
// One call: deal + activities + proposals
const result = await ddb.send(new QueryCommand({
  TableName: TABLE,
  KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
  ExpressionAttributeValues: {
    ':pk': `WS#${ws}`,
    ':prefix': `DEAL#${dealId}`,
  },
}));

const items = result.Items ?? [];
const deal = items.find(i => i.SK === `DEAL#${dealId}`);
const activities = items.filter(i => i.SK.startsWith(`DEAL#${dealId}#ACTIVITY#`));
const proposals = items.filter(i => i.SK.startsWith(`DEAL#${dealId}#PROPOSAL#`));
```

### Reverse timestamp for newest-first sort

```typescript
// backend/src/lib/timestamps.ts
const MAX_TS = 9999999999;

export function reverseTs(now: number = Date.now()): string {
  return String(MAX_TS - Math.floor(now / 1000)).padStart(10, '0');
}
```

Use in SK: `ACTIVITY#${reverseTs()}` — natural sort = newest first.

Or use `ScanIndexForward: false` to reverse natural sort at query time.

### Atomic counters

```typescript
await ddb.send(new UpdateCommand({
  TableName: TABLE,
  Key: { PK: `WS#${ws}`, SK: `AI_USAGE#${yearMonth}` },
  UpdateExpression: 'ADD #count :one',
  ExpressionAttributeNames: { '#count': 'proposals' },
  ExpressionAttributeValues: { ':one': 1 },
}));
```

## Stripping DDB Fields from Responses

Never return raw DDB items to clients. Strip `PK`, `SK`, `_search`, `GSI*PK`, `GSI*SK`.

```typescript
// backend/src/lib/ddb.ts
export function stripDdbFields<T extends Record<string, unknown>>(item: T): Omit<T, 'PK' | 'SK' | '_search' | `GSI${number}PK` | `GSI${number}SK`> {
  const { PK, SK, _search, ...rest } = item;
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (k.startsWith('GSI') && (k.endsWith('PK') || k.endsWith('SK'))) continue;
    cleaned[k] = v;
  }
  return cleaned as Omit<T, 'PK' | 'SK' | '_search'>;
}
```

Call in repository's read methods before returning.

## DDB Streams

Enabled on the table. Subscribes to:
- Notification dispatcher (DDB change → push notification)
- Audit log indexer (write to GSI8/9 async)
- Real-time WebSocket broadcaster (entity change → ws message)
- Search index sync (v2 only)

Stream consumer Lambdas receive batches. **Must be idempotent** — streams can replay.

## Type Definitions Pattern

Co-locate types + keys in the feature folder:

```typescript
// backend/src/features/deals/deal.types.ts
export interface Deal {
  id: string;
  workspaceId: string;
  ownerId: string;
  name: string;
  companyName?: string;
  contactName?: string;
  stage: string;
  value?: number; // cents
  expectedCloseDate?: string;
  status: 'open' | 'won' | 'lost';
  source: 'manual' | 'auto' | 'chrome' | 'import';
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
}

// Key helpers — no magic strings in service/repository
export const dealKeys = {
  pk: (workspaceId: string) => `WS#${workspaceId}`,
  sk: (dealId: string) => `DEAL#${dealId}`,
  skPrefix: () => 'DEAL#',
  activitySk: (dealId: string, reverseTs: string) => `DEAL#${dealId}#ACTIVITY#${reverseTs}`,
  activitySkPrefix: (dealId: string) => `DEAL#${dealId}#ACTIVITY#`,
} as const;
```

## Anti-Patterns: NEVER

| Anti-pattern | Use instead |
|--------------|-------------|
| `ScanCommand` | Always `QueryCommand` with PK condition |
| `BatchGetCommand` for items in same partition | Single `QueryCommand` |
| `getItem` in a loop | `BatchGetCommand` (100 items) or co-locate |
| Updating PK or SK | Delete + recreate (PK/SK are immutable) |
| Storing items >400KB | Move to S3, store URL in DDB |
| Query without `Limit` | Always set `Limit` (50 default, 200 max) |
| Math.random() for IDs | `ulid()` |
| Returning raw DDB items | Call `stripDdbFields()` first |
| Cross-workspace queries without scoping | Always include workspaceId |
| Magic strings for PK/SK construction | Use entity's `keys` helper |
| `attribute_not_exists` without `PK` | Use `attribute_not_exists(PK)` |

## Modeling New Entities — Workflow

1. **Define access patterns** (queries the app will make)
2. **Decide PK** — usually `WS#<workspaceId>` for workspace-scoped, `USER#<userId>` for user-scoped
3. **Decide SK** — `ENTITY#<id>` for primary, `ENTITY#<id>#CHILD#<ts>` for hierarchical
4. **Check if existing GSIs satisfy access patterns**
5. **If not, allocate a GSI** (we have 10 reserved; 8 used)
6. **Document keys** in the entity's `*.types.ts` file
7. **Update `docs/data-model.md`**

## Performance Targets

- Single-item GET: <20ms p95
- Query (page of 50): <50ms p95
- GSI query: <100ms p95
- Transaction (3 items): <50ms p95
- Cold-start GetItem on a Lambda: <200ms

If a query exceeds budget, profile with CloudWatch Insights and consider GSI / partition design.

## Common Drift Points

- **Reaching for `Scan`** because Query feels limited — re-read access patterns; design a GSI
- **`getItem` in a loop** — batch with `BatchGet` (100 items) or co-locate under same PK
- **Treating `workspaceId` as optional** — every entity is workspace-scoped except user-global
- **Forgetting `_search` field** — search breaks for that entity
- **Mixing entity types in same PK without SK prefix** — use SK prefixes religiously
- **Hardcoded keys in services** — always use entity's `keys` helper
- **No condition expression on update** — silently creates if missing (`attribute_exists(PK)`)
- **Returning raw DDB items** — strip metadata before response
- **Not handling `UnprocessedItems` from batch ops** — items silently fail
