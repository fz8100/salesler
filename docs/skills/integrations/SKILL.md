---
name: integrations
description: Patterns for third-party integrations — Dodo Payments, Gmail IMAP, Google Calendar OAuth, AWS SES, Slack, Chrome extension — plus AES-256-GCM credential encryption for per-user secrets stored in DDB. Use this skill whenever the user asks to integrate with, fix, or modify ANY external service. Trigger this even for "small" integration changes — signature verification, retry/backoff, idempotency, and credential encryption are easy to get wrong. NEVER store IMAP passwords, OAuth refresh tokens, or any per-user secret as plaintext in DDB — always use the AES-256-GCM helper from `lib/crypto.ts`.
---

# Third-Party Integrations

Patterns for every external service this app talks to.

**Read `project-conventions`, `code-quality-standards`, and `building-backend` first.**

## Universal Rules

1. **All per-user credentials AES-256-GCM encrypted** in DDB using master key from Lambda env var
2. **Verify webhook signatures** before processing — every webhook, every time
3. **Idempotent webhook handlers** — DDB-backed event ID dedupe
4. **Retry with exponential backoff + jitter** on transient failures
5. **Track integration health per workspace** — `lastSuccessAt`, `consecutiveFailures`, `status`
6. **Disconnect flow that wipes credentials** — never leave secrets behind
7. **Never log credentials** — logger auto-masks; verify in `building-backend`

## Credential Encryption: AES-256-GCM

Per-user secrets (IMAP passwords, OAuth refresh tokens, app passwords) are encrypted at rest in DDB using AES-256-GCM with a master key in Lambda env var.

**Use the helpers from `backend/src/lib/crypto.ts` (defined in `building-backend` skill).**

```typescript
import { encrypt, decrypt } from '@/lib/crypto';

// Store
const ciphertext = encrypt(plaintextPassword);
await integrationRepository.update(workspaceId, 'gmail', { encryptedPassword: ciphertext });

// Retrieve
const integration = await integrationRepository.get(workspaceId, 'gmail');
const password = decrypt(integration.encryptedPassword);
```

**Master key generation (one-time):**
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```
Store as GitHub Actions secret `MASTER_ENCRYPTION_KEY`, injected as Lambda env var on deploy.

**Key rotation (when needed, ~yearly):**
1. Add `MASTER_ENCRYPTION_KEY_NEW` to env (keep old as `MASTER_ENCRYPTION_KEY_OLD`)
2. Background job re-encrypts all credentials: decrypt with old → encrypt with new
3. Swap: new becomes current, retire old
4. Document in `docs/runbooks/key-rotation.md`

### Why not KMS

- KMS costs ~$1/key/month + $0.03 per 10K decrypts
- Our scale doesn't justify it at v1
- AES-256-GCM with a strong, secret master key is cryptographically equivalent
- Tradeoff: master key compromise → all credentials compromised. Mitigate by treating GH Actions secrets carefully and rotating yearly
- Revisit at 200+ active workspaces

## Universal Retry Pattern

```typescript
// backend/src/lib/retry.ts
interface RetryOpts {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryableStatusCodes?: number[];
  retryableErrorNames?: string[];
}

export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOpts = {}): Promise<T> {
  const max = opts.maxAttempts ?? 3;
  const base = opts.baseDelayMs ?? 1000;
  const cap = opts.maxDelayMs ?? 30_000;
  const retryStatuses = new Set(opts.retryableStatusCodes ?? [429, 500, 502, 503, 504]);
  const retryNames = new Set(opts.retryableErrorNames ?? ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND']);
  
  for (let attempt = 1; attempt <= max; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = (err as { status?: number; statusCode?: number }).status ?? (err as { statusCode?: number }).statusCode;
      const name = (err as Error).name;
      const code = (err as { code?: string }).code;
      const isRetryable = (status && retryStatuses.has(status)) || retryNames.has(name) || retryNames.has(code ?? '');
      if (!isRetryable || attempt === max) throw err;
      
      const delay = Math.min(base * Math.pow(2, attempt - 1) + Math.random() * 1000, cap);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  throw new Error('unreachable');
}
```

## Integration Health Tracking

DDB item per (workspace, integration):

```typescript
// backend/src/features/integrations/integration.types.ts
export interface Integration {
  workspaceId: string;
  type: 'gmail' | 'google_calendar' | 'slack' | 'dodo';
  status: 'connected' | 'disconnected' | 'error' | 'expired';
  encryptedCredentials?: string; // AES-256-GCM ciphertext
  publicMetadata?: { email?: string; teamName?: string; calendarId?: string };
  lastSuccessAt?: string;
  lastFailureAt?: string;
  consecutiveFailures: number;
  connectedAt: string;
  connectedBy: string;
  disconnectedAt?: string;
}
```

Update after every call:

```typescript
async function recordSuccess(workspaceId: string, type: string): Promise<void> {
  await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: { PK: `WS#${workspaceId}`, SK: `INTEGRATION#${type}` },
    UpdateExpression: 'SET lastSuccessAt = :now, consecutiveFailures = :zero, #status = :ok',
    ExpressionAttributeNames: { '#status': 'status' },
    ExpressionAttributeValues: { ':now': new Date().toISOString(), ':zero': 0, ':ok': 'connected' },
  }));
}

async function recordFailure(workspaceId: string, type: string, error: unknown): Promise<void> {
  const result = await ddb.send(new UpdateCommand({
    TableName: TABLE,
    Key: { PK: `WS#${workspaceId}`, SK: `INTEGRATION#${type}` },
    UpdateExpression: 'ADD consecutiveFailures :one SET lastFailureAt = :now, lastError = :err',
    ExpressionAttributeValues: { ':one': 1, ':now': new Date().toISOString(), ':err': (error as Error).message?.slice(0, 500) ?? 'unknown' },
    ReturnValues: 'ALL_NEW',
  }));
  
  if ((result.Attributes?.consecutiveFailures ?? 0) >= 5) {
    await markErrorState(workspaceId, type);
    await notifyUser(workspaceId, type);
  }
}
```

## Dodo Payments

### Webhook signature verification

```typescript
// backend/src/lambdas/webhooks/dodoWebhook.ts
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { AuthenticationError } from '@/lib/errors';
import { dodoEventService } from '@/features/billing/dodoEvent.service';

export async function handleDodoWebhook(req: Request, res: Response) {
  const signature = req.headers['x-dodo-signature'];
  if (typeof signature !== 'string') throw new AuthenticationError('Missing signature');
  
  const rawBody = (req.body as Buffer).toString('utf8');
  const expected = createHmac('sha256', env.DODO_WEBHOOK_SECRET).update(rawBody).digest('hex');
  
  const sigBuf = Buffer.from(signature, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new AuthenticationError('Invalid signature');
  }
  
  const event = JSON.parse(rawBody) as DodoEvent;
  
  // Acknowledge fast; process async
  res.status(200).json({ received: true });
  
  // Defer processing to EventBridge (max 5s in webhook handler)
  await publishEvent('dodo.webhook_received', { eventId: event.id, eventType: event.type, payload: event });
}
```

### Idempotency

```typescript
// backend/src/features/billing/dodoEvent.service.ts
export const dodoEventService = {
  async process(event: DodoEvent): Promise<void> {
    const already = await checkIdempotency(event.id);
    if (already) {
      logger.info('Dodo event already processed', { eventId: event.id });
      return;
    }
    
    switch (event.type) {
      case 'subscription.created':   await this.handleSubscriptionCreated(event);   break;
      case 'subscription.updated':   await this.handleSubscriptionUpdated(event);   break;
      case 'subscription.canceled':  await this.handleSubscriptionCanceled(event);  break;
      case 'invoice.paid':            await this.handleInvoicePaid(event);            break;
      case 'invoice.payment_failed':  await this.handleInvoicePaymentFailed(event);  break;
      default:                        logger.warn('Unhandled Dodo event type', { type: event.type });
    }
    
    await markProcessed(event.id, event.type);
  },
  
  // ... handlers
};
```

### Dodo Customer/Subscription → Workspace Lookup

Webhooks reference customer/subscription IDs. We need to map back to workspaceId. Use GSI3 and GSI4 (see `dynamodb-modeling`).

### Reconciliation Job

Daily scheduled Lambda compares our subscriptions to Dodo's truth — catches missed webhooks.

```typescript
// backend/src/lambdas/scheduled/dodoReconciliation.ts
import { dodoClient } from '@/lib/dodo';
import { subscriptionRepository } from '@/features/billing/subscription.repository';
import { logger } from '@/lib/logger';

export async function handler(): Promise<void> {
  const updatedSince = new Date(Date.now() - 25 * 3600 * 1000).toISOString();
  let cursor: string | undefined;
  
  do {
    const page = await dodoClient.subscriptions.list({ updated_since: updatedSince, cursor });
    for (const sub of page.data) {
      const local = await subscriptionRepository.getByDodoId(sub.id);
      if (!local) continue;
      if (local.status !== sub.status || local.currentPeriodEnd !== sub.current_period_end) {
        logger.warn('Dodo subscription drift detected', { dodoSubId: sub.id, workspaceId: local.workspaceId });
        await subscriptionRepository.updateFromDodo(local.workspaceId, sub);
      }
    }
    cursor = page.next_cursor;
  } while (cursor);
}
```

## Gmail IMAP (imapflow)

Per-user app passwords (encrypted) for IMAP polling + SMTP send.

### Connect flow

```typescript
// backend/src/features/integrations/gmail.service.ts
import { ImapFlow } from 'imapflow';
import { encrypt } from '@/lib/crypto';
import { ExternalServiceError } from '@/lib/errors';
import { integrationRepository } from './integration.repository';

export const gmailService = {
  async connect(workspaceId: string, userId: string, email: string, appPassword: string): Promise<void> {
    // Verify credentials by opening a connection
    const client = new ImapFlow({
      host: 'imap.gmail.com',
      port: 993,
      secure: true,
      auth: { user: email, pass: appPassword },
      logger: false,
    });
    
    try {
      await client.connect();
      await client.logout();
    } catch (err) {
      throw new ExternalServiceError('gmail', err);
    }
    
    await integrationRepository.upsert({
      workspaceId,
      type: 'gmail',
      status: 'connected',
      encryptedCredentials: encrypt(JSON.stringify({ email, appPassword })),
      publicMetadata: { email },
      consecutiveFailures: 0,
      connectedAt: new Date().toISOString(),
      connectedBy: userId,
    });
  },
};
```

### IMAP poll (every 2 min via EventBridge cron)

```typescript
// backend/src/lambdas/email-worker/imapPoller.ts
import { ImapFlow } from 'imapflow';
import { decrypt } from '@/lib/crypto';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { emailService } from '@/features/email/email.service';
import { withRetry } from '@/lib/retry';
import { logger } from '@/lib/logger';

export async function pollAllIntegrations(): Promise<void> {
  const integrations = await integrationRepository.listByType('gmail');
  
  await Promise.allSettled(integrations.map(integration => pollOne(integration).catch(err => {
    logger.error('IMAP poll failed', err, { workspaceId: integration.workspaceId });
  })));
}

async function pollOne(integration: Integration): Promise<void> {
  const { email, appPassword } = JSON.parse(decrypt(integration.encryptedCredentials!));
  
  const client = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: { user: email, pass: appPassword },
    logger: false,
  });
  
  await withRetry(() => client.connect(), { maxAttempts: 2 });
  
  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      const since = integration.lastSuccessAt
        ? new Date(integration.lastSuccessAt)
        : new Date(Date.now() - 24 * 3600 * 1000);
      
      const uids = await client.search({ since });
      
      for await (const message of client.fetch(uids, { envelope: true, source: true })) {
        await emailService.ingestEmail(integration.workspaceId, message);
      }
      
      await recordSuccess(integration.workspaceId, 'gmail');
    } finally {
      lock.release();
    }
  } finally {
    await client.logout();
  }
}
```

### SMTP Send (nodemailer)

```typescript
// backend/src/features/email/smtpSender.ts
import nodemailer from 'nodemailer';
import { decrypt } from '@/lib/crypto';

export async function sendViaUserSmtp(integration: Integration, opts: { to: string; subject: string; html: string; inReplyTo?: string }): Promise<void> {
  const { email, appPassword } = JSON.parse(decrypt(integration.encryptedCredentials!));
  
  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: email, pass: appPassword },
  });
  
  try {
    await transport.sendMail({
      from: email,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
      inReplyTo: opts.inReplyTo,
      references: opts.inReplyTo,
    });
  } finally {
    transport.close();
  }
}
```

## Google Calendar OAuth

OAuth 2.0 with refresh tokens. Refresh token stored AES-256-GCM encrypted.

### Connect flow

```typescript
// backend/src/features/integrations/googleCalendar.service.ts
import { google } from 'googleapis';
import { encrypt } from '@/lib/crypto';
import { env } from '@/lib/env';
import { ValidationError } from '@/lib/errors';

const oauth2Client = new google.auth.OAuth2(
  env.GOOGLE_OAUTH_CLIENT_ID,
  env.GOOGLE_OAUTH_CLIENT_SECRET,
  `${env.API_URL}/integrations/google-calendar/callback`,
);

export const googleCalendarService = {
  getAuthUrl(workspaceId: string, userId: string): string {
    const state = encrypt(JSON.stringify({ workspaceId, userId, ts: Date.now() }));
    return oauth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['https://www.googleapis.com/auth/calendar'],
      state,
    });
  },
  
  async handleCallback(code: string, state: string): Promise<{ workspaceId: string }> {
    const { workspaceId, userId, ts } = JSON.parse(decrypt(state));
    if (Date.now() - ts > 10 * 60 * 1000) throw new ValidationError('Auth state expired');
    
    const { tokens } = await oauth2Client.getToken(code);
    if (!tokens.refresh_token) throw new ValidationError('No refresh token returned — revoke + reconnect');
    
    const profileClient = new google.auth.OAuth2(env.GOOGLE_OAUTH_CLIENT_ID, env.GOOGLE_OAUTH_CLIENT_SECRET);
    profileClient.setCredentials(tokens);
    const { data: profile } = await google.oauth2('v2').userinfo.get({ auth: profileClient });
    
    await integrationRepository.upsert({
      workspaceId,
      type: 'google_calendar',
      status: 'connected',
      encryptedCredentials: encrypt(JSON.stringify({ refresh_token: tokens.refresh_token })),
      publicMetadata: { email: profile.email, calendarId: 'primary' },
      consecutiveFailures: 0,
      connectedAt: new Date().toISOString(),
      connectedBy: userId,
    });
    
    return { workspaceId };
  },
};
```

### Using OAuth credentials

```typescript
async function getCalendarClient(workspaceId: string) {
  const integration = await integrationRepository.get(workspaceId, 'google_calendar');
  if (!integration || integration.status !== 'connected') {
    throw new ValidationError('Google Calendar not connected');
  }
  
  const { refresh_token } = JSON.parse(decrypt(integration.encryptedCredentials!));
  const client = new google.auth.OAuth2(env.GOOGLE_OAUTH_CLIENT_ID, env.GOOGLE_OAUTH_CLIENT_SECRET);
  client.setCredentials({ refresh_token });
  
  return google.calendar({ version: 'v3', auth: client });
}
```

## AWS SES (Transactional Email)

Used for: welcome, verify-email, password-reset, billing receipts, daily-brief, notifications.

```typescript
// backend/src/lib/ses.ts
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { renderTemplate } from './emailTemplates';
import { env } from './env';
import { logger } from './logger';

const sesClient = new SESv2Client({ region: env.AWS_REGION });

export const sesService = {
  async sendEmail<T extends keyof EmailTemplates>(opts: {
    to: string | string[];
    template: T;
    data: EmailTemplates[T];
    workspaceId?: string;
  }): Promise<void> {
    const { subject, html, text } = await renderTemplate(opts.template, opts.data);
    
    await sesClient.send(new SendEmailCommand({
      FromEmailAddress: `Sales OS <noreply@${env.APP_URL.replace('https://', '')}>`,
      Destination: { ToAddresses: Array.isArray(opts.to) ? opts.to : [opts.to] },
      Content: {
        Simple: {
          Subject: { Data: subject },
          Body: { Html: { Data: html }, Text: { Data: text } },
        },
      },
      ConfigurationSetName: 'transactional',
      EmailTags: [
        { Name: 'template', Value: opts.template },
        ...(opts.workspaceId ? [{ Name: 'workspaceId', Value: opts.workspaceId }] : []),
      ],
    }));
    
    logger.info('Email sent', { template: opts.template, to: opts.to });
  },
};
```

### Bounce handling

Configure SES → SNS topic → webhooks Lambda. Handler updates user record:

```typescript
// backend/src/lambdas/webhooks/sesBounceHandler.ts
export async function handleSesBounce(req: Request, res: Response): Promise<Response> {
  const message = JSON.parse(req.body.toString());
  
  if (message.notificationType === 'Bounce') {
    for (const recipient of message.bounce.bouncedRecipients) {
      await userRepository.markEmailBounced(recipient.emailAddress, message.bounce.bounceType);
      logger.warn('Email bounced', { email: recipient.emailAddress, type: message.bounce.bounceType });
    }
  }
  
  return res.status(200).json({ received: true });
}
```

Hard bounces → mark user as `emailBounced`, stop sending. Soft bounces → log only.

## Slack Webhook

```typescript
// backend/src/lambdas/webhooks/slackWebhook.ts
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request, Response } from 'express';
import { env } from '@/lib/env';
import { AuthenticationError } from '@/lib/errors';

export async function handleSlackWebhook(req: Request, res: Response) {
  const timestamp = req.headers['x-slack-request-timestamp'];
  const signature = req.headers['x-slack-signature'];
  if (typeof timestamp !== 'string' || typeof signature !== 'string') {
    throw new AuthenticationError('Missing Slack headers');
  }
  
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 60 * 5) {
    throw new AuthenticationError('Timestamp too old');
  }
  
  const rawBody = (req.body as Buffer).toString('utf8');
  const baseString = `v0:${timestamp}:${rawBody}`;
  const expected = `v0=${createHmac('sha256', env.SLACK_SIGNING_SECRET!).update(baseString).digest('hex')}`;
  
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    throw new AuthenticationError('Invalid signature');
  }
  
  const payload = JSON.parse(rawBody);
  
  // URL verification
  if (payload.type === 'url_verification') {
    return res.json({ challenge: payload.challenge });
  }
  
  // Acknowledge fast; process async
  res.status(200).send();
  await publishEvent('slack.event_received', payload);
}
```

## Chrome Extension

**Separate codebase** (e.g., `chrome-extension/` repo or sibling folder). NOT in `frontend/`.

- Manifest V3
- Auth: long-lived API key per workspace (NOT JWT — extensions can't refresh easily)
- API key stored AES-256-GCM in DDB; revealed to user once on creation
- All requests include `Authorization: Bearer apikey_<token>` header
- Backend recognizes `apikey_` prefix → look up via separate GSI → resolve to workspaceId + scoped permissions

```typescript
// backend/src/lambdas/api/middleware/authenticate.ts (extended)
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new AuthenticationError();
    const token = header.slice(7);
    
    if (token.startsWith('apikey_')) {
      const apiKey = await apiKeyRepository.getByHash(hashToken(token));
      if (!apiKey || apiKey.revokedAt) throw new AuthenticationError();
      req.auth = {
        userId: apiKey.createdBy,
        workspaceId: apiKey.workspaceId,
        role: 'member',
        tier: apiKey.tier,
        sessionId: `apikey_${apiKey.keyId}`,
        isSuperAdmin: false,
        scopes: apiKey.scopes,
      };
    } else {
      const claims = await verifyJwt(token);
      req.auth = { /* ... as before ... */ };
    }
    next();
  } catch (err) { next(err); }
}
```

API key scopes: `deals:read`, `deals:write`, `contacts:read`, etc. Enforced per-endpoint.

## Disconnect Flow

When user disconnects an integration:

```typescript
async disconnect(workspaceId: string, type: IntegrationType, userId: string): Promise<void> {
  // 1. Mark as disconnected in DB (don't delete — preserve history)
  await integrationRepository.markDisconnected(workspaceId, type, userId);
  
  // 2. Wipe credentials immediately
  await integrationRepository.wipeCredentials(workspaceId, type);
  
  // 3. Cancel scheduled jobs that depend on this integration
  if (type === 'gmail') {
    await workspaceRepository.setFlag(workspaceId, 'imapPollingEnabled', false);
  }
  
  // 4. Audit log
  await auditService.log({
    workspaceId, userId,
    type: 'integration.disconnected',
    entityType: 'integration',
    entityId: type,
  });
}
```

## Common Drift Points

- **Storing IMAP password / OAuth refresh token in plaintext** — must be `encrypt()`-ed
- **Forgetting webhook signature verification** — process-anything is a vulnerability
- **Not using `timingSafeEqual`** — string comparison is timing-attack-able
- **Processing webhook synchronously** — ack fast; defer with EventBridge
- **No idempotency** — webhooks retry; you'll double-process
- **No retry on transient failures** — wrap external calls in `withRetry`
- **Not tracking health** — silent integration breakage; users surprised
- **Leaving credentials after disconnect** — `wipeCredentials` is mandatory
- **Logging webhook payloads raw** — let logger handle (auto-mask)
- **Hardcoded OAuth redirect URI** — use `env.API_URL`
- **Reusing OAuth state for replay** — encrypted state must include timestamp + expire
