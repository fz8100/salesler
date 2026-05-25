---
name: building-backend
description: Patterns for the Express-on-Lambda backend with 6-Lambda microservices grouping, layered architecture (route → controller → service → repository), env-var secrets, AES-256-GCM credential encryption, and structured logger with automatic sensitive-field masking. Use this skill whenever the user asks to build, fix, or modify any API endpoint, Lambda function, business logic, service, repository, route, middleware, event handler, scheduled job, or anything backend-related. Trigger this skill even for "small" backend changes — the 6-Lambda grouping, layering, and masking rules apply to every file.
---

# Building the Backend

Express on AWS Lambda + DynamoDB + EventBridge, deployed via Serverless Framework. Lives in `backend/` at repo root.

**Read `project-conventions` and `code-quality-standards` first.**

## Critical Reminders

- ✅ Express via `serverless-http` adapter — Lambda-native, not EC2
- ✅ 6-Lambda microservices grouping (memory + timeout per profile)
- ✅ Layered architecture: route → controller → service → repository
- ✅ All secrets in Lambda env vars (from GitHub Actions); NO Secrets Manager
- ✅ Per-user credentials AES-256-GCM encrypted in DDB; NO KMS
- ✅ Structured logger with auto-masking of sensitive fields
- ❌ No raw `console.log` — use `logger`
- ❌ No `process.env.X` scattered through code — single `env.ts` Zod-validated at boot
- ❌ Files >300 lines — split

## The 6 Lambdas

| Lambda | Memory | Timeout | Handles |
|--------|--------|---------|---------|
| `api` | 512MB | 10s | Express app — all sync HTTP routes |
| `ai-worker` | 1024MB | 120s | Anthropic calls — EventBridge triggered |
| `email-worker` | 1024MB | 300s | IMAP poll + SMTP send |
| `webhooks` | 512MB | 10s | Dodo, Slack, SES bounces |
| `websocket` | 512MB | 30s | $connect/$disconnect/$default + broadcaster |
| `scheduled` | 512MB | 60s | Cron-driven jobs |

Each in its own folder under `backend/src/lambdas/`. Business logic in `backend/src/features/` is imported by whichever Lambda needs it.

## File Layout

```
backend/src/
├── lambdas/
│   ├── api/
│   │   ├── index.ts                # serverless-http(app)
│   │   ├── app.ts                  # Express app setup
│   │   ├── routes/
│   │   │   ├── auth.routes.ts
│   │   │   ├── deals.routes.ts
│   │   │   ├── proposals.routes.ts
│   │   │   └── ...
│   │   └── middleware/
│   │       ├── authenticate.ts
│   │       ├── requireRole.ts
│   │       ├── requireTier.ts
│   │       ├── errorHandler.ts
│   │       └── requestLogger.ts
│   ├── ai-worker/
│   │   └── index.ts                # EventBridge handler
│   ├── email-worker/
│   │   ├── index.ts                # Both cron + EventBridge
│   │   ├── imapPoller.ts
│   │   └── smtpSender.ts
│   ├── webhooks/
│   │   ├── index.ts                # Express mini-app for webhook routes
│   │   ├── dodoWebhook.ts
│   │   ├── slackWebhook.ts
│   │   └── sesBounceHandler.ts
│   ├── websocket/
│   │   ├── connect.ts
│   │   ├── disconnect.ts
│   │   ├── default.ts
│   │   └── broadcaster.ts
│   └── scheduled/
│       ├── dailyBriefGenerator.ts
│       ├── reminderChecker.ts
│       └── dodoReconciliation.ts
│
├── features/                       # Feature-grouped business logic
│   ├── auth/
│   │   ├── auth.controller.ts
│   │   ├── auth.service.ts
│   │   ├── auth.repository.ts
│   │   ├── auth.schemas.ts
│   │   └── auth.types.ts
│   ├── deals/
│   │   ├── deal.controller.ts
│   │   ├── deal.service.ts
│   │   ├── deal.repository.ts
│   │   ├── deal.schemas.ts
│   │   └── deal.types.ts
│   └── ...
│
├── lib/                            # Shared infrastructure
│   ├── ddb.ts                      # DDB client + helpers
│   ├── env.ts                      # Zod-validated env
│   ├── jwt.ts                      # JWT sign/verify
│   ├── crypto.ts                   # AES-256-GCM helpers
│   ├── logger.ts                   # Structured + masking
│   ├── response.ts                 # API envelope helpers
│   ├── errors.ts                   # Error class hierarchy
│   ├── eventbridge.ts              # publishEvent
│   ├── ai.ts                       # Anthropic client (cached)
│   ├── ses.ts                      # Email sending
│   └── apiGatewayClient.ts         # PostToConnection for WS
│
├── constants/
│   ├── index.ts
│   ├── dealStages.ts
│   ├── tiers.ts
│   └── errorCodes.ts
│
└── types/                          # Cross-feature types only
    └── ...
```

## Layered Architecture

Every feature follows this chain:

```
Route (Express) → Controller → Service → Repository → DynamoDB
```

### Route — sets up Express endpoint

```typescript
// backend/src/lambdas/api/routes/deals.routes.ts
import { Router } from 'express';
import { dealController } from '@/features/deals/deal.controller';
import { authenticate } from '../middleware/authenticate';
import { requireTier } from '../middleware/requireTier';

export const dealsRouter = Router();

dealsRouter.use(authenticate); // all routes require auth

dealsRouter.get('/', dealController.list);
dealsRouter.post('/', dealController.create);
dealsRouter.get('/:id', dealController.get);
dealsRouter.patch('/:id', dealController.update);
dealsRouter.delete('/:id', dealController.delete);
```

### Controller — HTTP-aware; parse, validate, call service, format response

```typescript
// backend/src/features/deals/deal.controller.ts
import type { Request, Response, NextFunction } from 'express';
import { dealService } from './deal.service';
import { createDealSchema, listDealsQuerySchema } from './deal.schemas';
import { ok, created } from '@/lib/response';

export const dealController = {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const body = createDealSchema.parse(req.body);
      const deal = await dealService.create(req.auth, body);
      return created(res, deal);
    } catch (err) { next(err); }
  },
  
  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const query = listDealsQuerySchema.parse(req.query);
      const result = await dealService.list(req.auth, query);
      return ok(res, result);
    } catch (err) { next(err); }
  },
  
  // ... get, update, delete
};
```

### Service — business logic; no HTTP, no DDB

```typescript
// backend/src/features/deals/deal.service.ts
import { ulid } from 'ulid';
import { dealRepository } from './deal.repository';
import { publishEvent } from '@/lib/eventbridge';
import { auditLog } from '@/features/audit/audit.service';
import { ConflictError } from '@/lib/errors';
import type { AuthContext } from '@/features/auth/auth.types';
import type { CreateDealInput, Deal, ListDealsFilters } from './deal.types';

export const dealService = {
  async create(ctx: AuthContext, input: CreateDealInput): Promise<Deal> {
    const deal: Deal = {
      id: `deal_${ulid()}`,
      workspaceId: ctx.workspaceId,
      ownerId: ctx.userId,
      ...input,
      status: 'open',
      source: 'manual',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    
    await dealRepository.create(deal);
    
    await Promise.all([
      publishEvent('deal.created', { dealId: deal.id, workspaceId: ctx.workspaceId, userId: ctx.userId }),
      auditLog(ctx, { type: 'deal.created', entityType: 'deal', entityId: deal.id, metadata: { source: 'manual' } }),
    ]);
    
    return deal;
  },
  
  async list(ctx: AuthContext, filters: ListDealsFilters) {
    return dealRepository.listByWorkspace(ctx.workspaceId, filters);
  },
};
```

### Repository — DDB queries only; returns typed entities

```typescript
// backend/src/features/deals/deal.repository.ts
import { ddb, TABLE } from '@/lib/ddb';
import { ConflictError } from '@/lib/errors';
import type { Deal, ListDealsFilters } from './deal.types';
import { PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';

export const dealRepository = {
  async create(deal: Deal): Promise<void> {
    try {
      await ddb.send(new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${deal.workspaceId}`,
          SK: `DEAL#${deal.id}`,
          _search: `${deal.name} ${deal.companyName ?? ''}`.toLowerCase(),
          ...deal,
        },
        ConditionExpression: 'attribute_not_exists(PK)',
      }));
    } catch (err) {
      if ((err as Error).name === 'ConditionalCheckFailedException') {
        throw new ConflictError('Deal already exists');
      }
      throw err;
    }
  },
  
  async listByWorkspace(workspaceId: string, filters: ListDealsFilters) {
    const result = await ddb.send(new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `WS#${workspaceId}`,
        ':prefix': 'DEAL#',
      },
      Limit: filters.limit ?? 50,
      ExclusiveStartKey: filters.cursor ? decodeCursor(filters.cursor) : undefined,
    }));
    
    return {
      items: (result.Items ?? []).map(stripDdbFields) as Deal[],
      nextCursor: result.LastEvaluatedKey ? encodeCursor(result.LastEvaluatedKey) : null,
    };
  },
};
```

## Express App Setup

```typescript
// backend/src/lambdas/api/app.ts
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { authRouter } from './routes/auth.routes';
import { dealsRouter } from './routes/deals.routes';
import { proposalsRouter } from './routes/proposals.routes';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { env } from '@/lib/env';

export function createApp(): Express {
  const app = express();
  
  app.use(helmet());
  app.use(cors({
    origin: [env.APP_URL, env.ADMIN_URL].filter(Boolean),
    credentials: true,
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(requestLogger);
  
  app.get('/health', (_, res) => res.json({ success: true, data: { status: 'ok' } }));
  
  app.use('/auth', authRouter);
  app.use('/deals', dealsRouter);
  app.use('/proposals', proposalsRouter);
  // ... mount other routers
  
  app.use(errorHandler); // last
  return app;
}
```

```typescript
// backend/src/lambdas/api/index.ts
import serverless from 'serverless-http';
import { createApp } from './app';

const app = createApp();
export const handler = serverless(app);
```

## Authentication Middleware

```typescript
// backend/src/lambdas/api/middleware/authenticate.ts
import type { Request, Response, NextFunction } from 'express';
import { verifyJwt } from '@/lib/jwt';
import { AuthenticationError } from '@/lib/errors';
import type { AuthContext } from '@/features/auth/auth.types';

declare module 'express-serve-static-core' {
  interface Request {
    auth: AuthContext;
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new AuthenticationError();
    
    const token = header.slice(7);
    const claims = await verifyJwt(token);
    
    req.auth = {
      userId: claims.sub,
      workspaceId: claims.ws,
      role: claims.role,
      tier: claims.tier,
      sessionId: claims.sid,
      isSuperAdmin: claims.sa === true,
    };
    next();
  } catch (err) { next(err); }
}
```

## Env Config (Zod)

```typescript
// backend/src/lib/env.ts
import { z } from 'zod';

const schema = z.object({
  STAGE: z.enum(['dev', 'staging', 'prod']),
  AWS_REGION: z.string().default('us-east-1'),
  MAIN_TABLE: z.string().min(1),
  EVENT_BUS_NAME: z.string().min(1),
  WS_API_ENDPOINT: z.string().url(),
  
  JWT_PRIVATE_KEY: z.string().min(1),
  JWT_PUBLIC_KEY: z.string().min(1),
  
  MASTER_ENCRYPTION_KEY: z.string().length(44), // base64(32 bytes) = 44 chars
  
  ANTHROPIC_API_KEY: z.string().startsWith('sk-ant-'),
  DODO_API_KEY: z.string().min(1),
  DODO_WEBHOOK_SECRET: z.string().min(1),
  DEEPGRAM_API_KEY: z.string().min(1),
  SLACK_SIGNING_SECRET: z.string().min(1).optional(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
  
  VAPID_PRIVATE_KEY: z.string().min(1),
  VAPID_SUBJECT: z.string().email().or(z.string().url()),
  
  SUPERADMIN_USER_IDS: z.string().transform(s => s.split(',').filter(Boolean)).pipe(z.array(z.string())),
  
  APP_URL: z.string().url(),
  API_URL: z.string().url(),
  ADMIN_URL: z.string().url().optional(),
});

export const env = schema.parse(process.env);
export type Env = z.infer<typeof schema>;
```

Throws on Lambda cold start if any required var is missing/invalid.

## AES-256-GCM Crypto Helpers

```typescript
// backend/src/lib/crypto.ts
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { env } from './env';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

function getMasterKey(): Buffer {
  return Buffer.from(env.MASTER_ENCRYPTION_KEY, 'base64');
}

/**
 * Encrypts plaintext using AES-256-GCM.
 * Output format: base64(iv || ciphertext || authTag)
 */
export function encrypt(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getMasterKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, ciphertext, tag]).toString('base64');
}

export function decrypt(payload: string): string {
  const data = Buffer.from(payload, 'base64');
  const iv = data.subarray(0, IV_LENGTH);
  const tag = data.subarray(data.length - TAG_LENGTH);
  const ciphertext = data.subarray(IV_LENGTH, data.length - TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, getMasterKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}
```

Master key generation (one-time):
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
Store as GitHub Actions secret `MASTER_ENCRYPTION_KEY`, injected into Lambda env var on deploy.

## Logger with Sensitive-Field Masking

```typescript
// backend/src/lib/logger.ts
const REDACT_FIELDS = new Set([
  'password', 'currentPassword', 'newPassword', 'confirmPassword',
  'token', 'accessToken', 'refreshToken', 'apiKey', 'secret',
  'appPassword', 'webhookSecret', 'clientSecret',
  'masterKey', 'encryptionKey', 'jwtPrivateKey',
  'authorization', 'cookie', 'set-cookie',
]);

const PARTIAL_MASK_FIELDS: Record<string, (v: string) => string> = {
  email: maskEmail,
  phoneNumber: maskPhone,
  phone: maskPhone,
  creditCard: maskCard,
  cardNumber: maskCard,
};

function maskEmail(v: string): string {
  const [local, domain] = v.split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

function maskPhone(v: string): string {
  const digits = v.replace(/\D/g, '');
  return digits.length < 4 ? '***' : `***-***-${digits.slice(-4)}`;
}

function maskCard(v: string): string {
  const digits = v.replace(/\D/g, '');
  return digits.length < 4 ? '***' : `**** **** **** ${digits.slice(-4)}`;
}

function maskValue(value: unknown, depth = 0): unknown {
  if (depth > 10) return '[DEPTH_LIMIT]';
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(v => maskValue(v, depth + 1));
  
  const result: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    const lowerKey = key.toLowerCase();
    if (REDACT_FIELDS.has(lowerKey)) {
      result[key] = '[REDACTED]';
    } else if (lowerKey in PARTIAL_MASK_FIELDS && typeof v === 'string') {
      result[key] = PARTIAL_MASK_FIELDS[lowerKey](v);
    } else if (typeof v === 'object') {
      result[key] = maskValue(v, depth + 1);
    } else {
      result[key] = v;
    }
  }
  return result;
}

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

function log(level: LogLevel, msg: string, meta?: Record<string, unknown>, error?: unknown) {
  const entry: Record<string, unknown> = {
    level,
    msg,
    timestamp: new Date().toISOString(),
    ...(meta ? (maskValue(meta) as Record<string, unknown>) : {}),
  };
  if (error instanceof Error) {
    entry.error = { name: error.name, message: error.message, stack: error.stack };
  } else if (error !== undefined) {
    entry.error = maskValue(error);
  }
  const out = level === 'error' || level === 'warn' ? console.error : console.log;
  out(JSON.stringify(entry));
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => log('debug', msg, meta),
  info:  (msg: string, meta?: Record<string, unknown>) => log('info', msg, meta),
  warn:  (msg: string, meta?: Record<string, unknown>, error?: unknown) => log('warn', msg, meta, error),
  error: (msg: string, error?: unknown, meta?: Record<string, unknown>) => log('error', msg, meta, error),
};
```

## Response Envelope Helpers

```typescript
// backend/src/lib/response.ts
import type { Response } from 'express';

export function ok<T>(res: Response, data: T) {
  return res.status(200).json({ success: true, data });
}

export function created<T>(res: Response, data: T) {
  return res.status(201).json({ success: true, data });
}

export function noContent(res: Response) {
  return res.status(204).send();
}

export function error(res: Response, status: number, code: string, message: string, details?: unknown) {
  return res.status(status).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  });
}
```

## Error Class Hierarchy

```typescript
// backend/src/lib/errors.ts
export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class AuthenticationError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, 'AUTHENTICATION_REQUIRED', 401);
  }
}

export class AuthorizationError extends AppError {
  constructor(message = 'Not authorized') {
    super(message, 'AUTHORIZATION_DENIED', 403);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super(message, 'VALIDATION_ERROR', 400, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found') {
    super(message, 'NOT_FOUND', 404);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 'CONFLICT', 409);
  }
}

export class TierLimitError extends AppError {
  constructor(message: string) {
    super(message, 'TIER_LIMIT_REACHED', 402);
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests') {
    super(message, 'RATE_LIMITED', 429);
  }
}

export class ExternalServiceError extends AppError {
  constructor(service: string, cause?: unknown) {
    super(`External service error: ${service}`, 'EXTERNAL_SERVICE_ERROR', 502, { service });
  }
}
```

## Error Handler Middleware

```typescript
// backend/src/lambdas/api/middleware/errorHandler.ts
import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { error as errResponse } from '@/lib/response';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const ve = new ValidationError('Invalid input', err.flatten().fieldErrors);
    return errResponse(res, ve.statusCode, ve.code, ve.message, ve.details);
  }
  
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, err, { code: err.code, path: req.path });
    } else {
      logger.info('Handled error', { code: err.code, path: req.path });
    }
    return errResponse(res, err.statusCode, err.code, err.message, err.details);
  }
  
  logger.error('Unhandled error', err, { path: req.path });
  return errResponse(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}
```

## DDB Client

```typescript
// backend/src/lib/ddb.ts
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { env } from './env';

const client = new DynamoDBClient({ region: env.AWS_REGION });

export const ddb = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true, convertEmptyValues: false },
});

export const TABLE = env.MAIN_TABLE;
```

See `dynamodb-modeling` for query patterns.

## EventBridge

```typescript
// backend/src/lib/eventbridge.ts
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { env } from './env';

const client = new EventBridgeClient({ region: env.AWS_REGION });

export async function publishEvent<T extends Record<string, unknown>>(
  type: string,
  detail: T,
): Promise<void> {
  await client.send(new PutEventsCommand({
    Entries: [{
      Source: `app.${type.split('.')[0]}`,
      DetailType: type,
      Detail: JSON.stringify(detail),
      EventBusName: env.EVENT_BUS_NAME,
    }],
  }));
}
```

## Scheduled Jobs

EventBridge scheduled rules trigger handlers in `lambdas/scheduled/`. Handlers receive `ScheduledEvent`, not Express `Request`.

```typescript
// backend/src/lambdas/scheduled/dailyBriefGenerator.ts
import type { ScheduledEvent } from 'aws-lambda';
import { briefService } from '@/features/brief/brief.service';
import { logger } from '@/lib/logger';

export async function handler(event: ScheduledEvent): Promise<void> {
  logger.info('Daily brief job started', { time: event.time });
  
  try {
    const candidates = await briefService.listUsersDueForBrief();
    await Promise.allSettled(candidates.map(c => briefService.generateAndDeliver(c)));
    logger.info('Daily brief job completed', { count: candidates.length });
  } catch (err) {
    logger.error('Daily brief job failed', err);
    throw err; // EventBridge retries
  }
}
```

## Webhooks Lambda

Separate Lambda from `api` — different IAM, can be made public without exposing API surface.

```typescript
// backend/src/lambdas/webhooks/index.ts
import express from 'express';
import serverless from 'serverless-http';
import { handleDodoWebhook } from './dodoWebhook';
import { handleSlackWebhook } from './slackWebhook';
import { handleSesBounce } from './sesBounceHandler';
import { errorHandler } from '../api/middleware/errorHandler';

const app = express();
app.use(express.raw({ type: '*/*', limit: '1mb' })); // raw body for signature verification

app.post('/dodo', handleDodoWebhook);
app.post('/slack', handleSlackWebhook);
app.post('/ses-bounce', handleSesBounce);
app.use(errorHandler);

export const handler = serverless(app);
```

See `integrations` skill for signature verification patterns.

## Idempotency for Webhooks

```typescript
async function checkIdempotency(eventId: string): Promise<boolean> {
  const result = await ddb.send(new GetCommand({
    TableName: TABLE,
    Key: { PK: `WEBHOOK_EVENT#${eventId}`, SK: 'METADATA' },
  }));
  return Boolean(result.Item?.processed);
}

async function markProcessed(eventId: string, eventType: string): Promise<void> {
  await ddb.send(new PutCommand({
    TableName: TABLE,
    Item: {
      PK: `WEBHOOK_EVENT#${eventId}`,
      SK: 'METADATA',
      eventType,
      processed: true,
      processedAt: new Date().toISOString(),
      expiresAt: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
    },
  }));
}
```

## Rate Limiting

DDB-based counter with TTL.

```typescript
// backend/src/lib/rateLimit.ts
import { ddb, TABLE } from './ddb';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { RateLimitError } from './errors';

export async function checkRateLimit(key: string, max: number, windowSec: number): Promise<void> {
  const result = await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: { PK: `RATELIMIT#${key}`, SK: 'COUNTER' },
    UpdateExpression: 'ADD #count :one SET expiresAt = if_not_exists(expiresAt, :exp)',
    ExpressionAttributeNames: { '#count': 'count' },
    ExpressionAttributeValues: { ':one': 1, ':exp': Math.floor(Date.now() / 1000) + windowSec },
    ReturnValues: 'ALL_NEW',
  }));
  
  const count = Number(result.Attributes?.count ?? 0);
  if (count > max) throw new RateLimitError(`Rate limit exceeded: ${count}/${max} per ${windowSec}s`);
}
```

## Request Logger Middleware

```typescript
// backend/src/lambdas/api/middleware/requestLogger.ts
import type { Request, Response, NextFunction } from 'express';
import { logger } from '@/lib/logger';

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on('finish', () => {
    logger.info('Request', {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Date.now() - start,
      userId: req.auth?.userId,
      workspaceId: req.auth?.workspaceId,
    });
  });
  next();
}
```

Body is NOT logged here — automatic; sensitive fields would be exposed. If you need body logging for a specific endpoint, pass it through `logger` (auto-masks).

## Cold Starts

- Keep bundle small (esbuild, tree-shake AWS SDK v3 imports — never `import * as AWS`)
- Reuse clients at module scope, not inside handlers
- ARM64 architecture (cheaper + faster)
- Lazy-load heavy deps (e.g., import Anthropic SDK only in ai-worker)

## Serverless Framework Config

`backend/serverless.yml`:

```yaml
service: sales-os-backend
frameworkVersion: '3'

provider:
  name: aws
  runtime: nodejs20.x
  architecture: arm64
  region: ${env:AWS_REGION, 'us-east-1'}
  stage: ${opt:stage, 'dev'}
  environment:
    STAGE: ${self:provider.stage}
    MAIN_TABLE: ${self:custom.tableName}
    EVENT_BUS_NAME: ${self:custom.busName}
    # Secrets injected by GitHub Actions
    JWT_PRIVATE_KEY: ${env:JWT_PRIVATE_KEY}
    JWT_PUBLIC_KEY: ${env:JWT_PUBLIC_KEY}
    MASTER_ENCRYPTION_KEY: ${env:MASTER_ENCRYPTION_KEY}
    ANTHROPIC_API_KEY: ${env:ANTHROPIC_API_KEY}
    DODO_API_KEY: ${env:DODO_API_KEY}
    DODO_WEBHOOK_SECRET: ${env:DODO_WEBHOOK_SECRET}
    DEEPGRAM_API_KEY: ${env:DEEPGRAM_API_KEY}
    VAPID_PRIVATE_KEY: ${env:VAPID_PRIVATE_KEY}
    VAPID_SUBJECT: ${env:VAPID_SUBJECT}
    SUPERADMIN_USER_IDS: ${env:SUPERADMIN_USER_IDS}
    APP_URL: ${env:APP_URL}
    API_URL: ${env:API_URL}

functions:
  api:
    handler: src/lambdas/api/index.handler
    memorySize: 512
    timeout: 10
    events:
      - httpApi: '*'
  
  aiWorker:
    handler: src/lambdas/ai-worker/index.handler
    memorySize: 1024
    timeout: 120
    events:
      - eventBridge:
          pattern: { source: ['app.proposal', 'app.email', 'app.brief', 'app.voice'] }
  
  emailWorker:
    handler: src/lambdas/email-worker/index.handler
    memorySize: 1024
    timeout: 300
    events:
      - schedule: rate(2 minutes)
      - eventBridge:
          pattern: { source: ['app.email'], detail-type: ['email.send'] }
  
  webhooks:
    handler: src/lambdas/webhooks/index.handler
    memorySize: 512
    timeout: 10
    events:
      - httpApi:
          path: /webhooks/{proxy+}
          method: '*'
  
  wsConnect:
    handler: src/lambdas/websocket/connect.handler
    memorySize: 512
    timeout: 30
    events: [{ websocket: { route: $connect } }]
  
  wsDisconnect:
    handler: src/lambdas/websocket/disconnect.handler
    memorySize: 512
    timeout: 30
    events: [{ websocket: { route: $disconnect } }]
  
  wsDefault:
    handler: src/lambdas/websocket/default.handler
    memorySize: 512
    timeout: 30
    events: [{ websocket: { route: $default } }]
  
  wsBroadcaster:
    handler: src/lambdas/websocket/broadcaster.handler
    memorySize: 512
    timeout: 30
    events:
      - eventBridge:
          pattern: { source: ['app.deal', 'app.email', 'app.proposal', 'app.notification'] }
  
  scheduled:
    handler: src/lambdas/scheduled/index.handler
    memorySize: 512
    timeout: 60
    events:
      - schedule: rate(1 hour) # multiplexed; dispatch inside handler
```

## GitHub Actions Deploy

`.github/workflows/deploy-backend.yml`:

```yaml
name: Deploy Backend
on:
  push:
    branches: [main]
    paths: ['backend/**']

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - working-directory: backend
        run: npm ci
      - working-directory: backend
        run: npm run deploy:prod
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
          JWT_PRIVATE_KEY: ${{ secrets.JWT_PRIVATE_KEY }}
          JWT_PUBLIC_KEY: ${{ secrets.JWT_PUBLIC_KEY }}
          MASTER_ENCRYPTION_KEY: ${{ secrets.MASTER_ENCRYPTION_KEY }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          DODO_API_KEY: ${{ secrets.DODO_API_KEY }}
          DODO_WEBHOOK_SECRET: ${{ secrets.DODO_WEBHOOK_SECRET }}
          DEEPGRAM_API_KEY: ${{ secrets.DEEPGRAM_API_KEY }}
          VAPID_PRIVATE_KEY: ${{ secrets.VAPID_PRIVATE_KEY }}
          VAPID_SUBJECT: ${{ secrets.VAPID_SUBJECT }}
          SUPERADMIN_USER_IDS: ${{ secrets.SUPERADMIN_USER_IDS }}
          APP_URL: ${{ secrets.APP_URL }}
          API_URL: ${{ secrets.API_URL }}
```

## CloudWatch Log Retention

Set in `serverless.yml`:

```yaml
provider:
  logRetentionInDays: 30
```

Or per-function in resources for audit/security Lambdas (90 days).

## Common Drift Points

- **Controller doing DDB queries** — push to repository
- **Service receiving `req`** — service receives `AuthContext` + DTO, not Express objects
- **Repository with business logic** — repository is dumb; only queries + entity mapping
- **`process.env.X` scattered** — use `env.X` from `lib/env.ts`
- **Hardcoded sensitive values** — env var via GitHub Actions
- **Forgetting workspaceId in query** — every query MUST scope
- **Logging raw error objects** — pass `error` as second arg to `logger.error`
- **Logging request bodies** — let `logger` handle (auto-mask)
- **Heavy work in webhook handler** — keep <5s; defer to EventBridge
- **Express middleware doing DDB work without `next(err)`** — always `next(err)` on throw
