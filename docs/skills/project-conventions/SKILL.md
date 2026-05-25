---
name: project-conventions
description: Master conventions and locked technical decisions for this sales OS project. Use this skill at the start of EVERY coding task — before writing any code, creating any file, or running any command. Covers the stack (Next.js on Amplify, Express on Lambda, DynamoDB single-table, Dodo Payments, Anthropic API), repo structure (frontend/ + backend/ in one repo, no monorepo workspaces), file naming, multi-tenancy invariants, security rules (env-var secrets, AES-256-GCM for user credentials, log masking), PWA from start, superadmin portal, and the explicit list of anti-patterns to avoid. Trigger this skill whenever the user asks to build a feature, fix a bug, refactor code, set up infrastructure, or makes ANY change to this codebase. Do not start working without consulting this skill first — most "looks correct" code that violates these conventions has to be rewritten.
---

# Project Conventions: Sales OS

AI-native sales OS for founder-led sellers. Built solo by an indie founder. Goal: $10K MRR in 12–18 months.

**Before writing any code, read this skill AND `code-quality-standards` in full.** They are the two foundational skills. Most drift comes from defaulting to "popular" choices instead of the locked decisions below.

## Locked Stack

| Layer | Choice | Notes |
|-------|--------|-------|
| **Frontend** | Next.js (latest) + Tailwind CSS + TypeScript | App Router; strict TS |
| **Frontend hosting** | **AWS Amplify** | NOT Vercel; Amplify env vars per environment |
| **Backend** | **Express on AWS Lambda** | Via `serverless-http` adapter; 6-Lambda microservices split |
| **API gateway** | AWS API Gateway (REST + WebSocket) | HTTP API for REST |
| **Database** | **DynamoDB single-table** | ONE table, ZERO scans, indexed access patterns |
| **Event bus** | AWS EventBridge | Async workflows + scheduled rules |
| **Auth** | Custom JWT (argon2id, 15min access + 30day rotating refresh) | NOT Clerk, NOT NextAuth |
| **AI** | Anthropic SDK directly (Haiku 4.5 + Sonnet 4.5 + prompt caching) | NO LangChain, NO wrappers |
| **Voice/transcription** | Deepgram | Fast + cheap |
| **PDF generation** | @react-pdf/renderer | Server-side |
| **Payments** | Dodo Payments | NOT Stripe — MoR for global VAT |
| **Email — transactional** | AWS SES | Welcome, receipts, notifications |
| **Email — user-sent** | nodemailer + IMAP/SMTP | Per-user credentials |
| **Email — inbound poll** | imapflow + EventBridge cron | Every 2 min |
| **Real-time** | API Gateway WebSocket APIs | NOT Pusher/Ably/Socket.IO |
| **Secrets — system** | **Lambda env vars** (injected by GitHub Actions) | NOT Secrets Manager (cost) |
| **Secrets — frontend** | **Amplify env vars per environment** | `NEXT_PUBLIC_*` for client-readable |
| **Per-user credentials** | **AES-256-GCM in DDB** (master key in Lambda env var) | NOT KMS (cost) |
| **Error tracking** | CloudWatch only (Sentry deferred) | 30-day app log retention, 90-day audit |
| **PWA** | `next-pwa` (Workbox) | Day-1 requirement; manifest + service worker + push |

## Repo Structure

**One git repo, two independent folders, no workspace linking, no shared types.**

```
your-repo/
├── frontend/
│   ├── package.json                # Independent
│   ├── tsconfig.json
│   ├── next.config.js              # next-pwa wrapped
│   ├── public/
│   │   ├── manifest.json
│   │   └── icons/                  # 192, 512, maskable
│   ├── src/
│   │   ├── app/                    # Next.js App Router
│   │   │   ├── (auth)/             # Login, signup, etc.
│   │   │   ├── (app)/              # Authenticated app routes
│   │   │   ├── (admin)/            # Superadmin routes /admin/*
│   │   │   └── proposal/[token]/   # Public proposal viewer
│   │   ├── components/             # PascalCase.tsx
│   │   ├── features/               # Feature-grouped components/hooks
│   │   ├── lib/                    # camelCase.ts (api, auth-client, logger, etc.)
│   │   ├── hooks/                  # useXxx.ts
│   │   ├── types/                  # Local types only
│   │   └── constants/              # No magic strings
│   └── .env.local                  # Dev only; production via Amplify env vars
│
├── backend/
│   ├── package.json                # Independent
│   ├── tsconfig.json               # Strict
│   ├── serverless.yml              # OR cdk.json
│   ├── src/
│   │   ├── lambdas/                # 6 Lambdas, one folder each
│   │   │   ├── api/                # Express app (sync HTTP)
│   │   │   ├── ai-worker/          # Async AI calls
│   │   │   ├── email-worker/       # IMAP/SMTP
│   │   │   ├── webhooks/           # Dodo/Slack/SES
│   │   │   ├── websocket/          # WS handlers + broadcaster
│   │   │   └── scheduled/          # Cron-driven
│   │   ├── features/               # Feature-grouped business logic
│   │   │   ├── deals/
│   │   │   │   ├── deal.controller.ts
│   │   │   │   ├── deal.service.ts
│   │   │   │   ├── deal.repository.ts
│   │   │   │   ├── deal.types.ts
│   │   │   │   └── deal.schemas.ts
│   │   │   └── ...
│   │   ├── lib/                    # ddb, auth, crypto, logger, env, response
│   │   ├── middleware/             # Express middleware
│   │   ├── types/                  # Shared local types
│   │   └── constants/
│   └── .env                        # Dev only; production via GitHub Actions → Lambda env vars
│
├── docs/                           # Feature + screen specs
├── skills/                         # Claude Code skills (this folder)
└── .github/
    └── workflows/
        ├── deploy-frontend.yml     # Amplify deploy
        └── deploy-backend.yml      # Serverless deploy with secrets
```

**No `packages/shared/`. No npm workspaces.** Types that need to exist on both sides are duplicated. If a type changes on backend, manually update frontend (or write a one-time sync script).

## Lambda Microservices: 6-Function Split

Grouped by resource consumption profile. Each has tailored memory, timeout, and IAM permissions.

| Lambda | Memory | Timeout | Handles |
|--------|--------|---------|---------|
| `api` | 512MB | 10s | Express — all sync HTTP routes (auth, deals, contacts, proposals, settings) |
| `ai-worker` | 1024MB | 120s | All Anthropic calls — EventBridge triggered |
| `email-worker` | 1024MB | 300s | IMAP polling + SMTP send — cron + EventBridge |
| `webhooks` | 512MB | 10s | Dodo, Slack, SES bounce handlers |
| `websocket` | 512MB | 30s | $connect, $disconnect, $default, broadcaster |
| `scheduled` | 512MB | 60s | Daily brief, reminders, reconciliation — cron-driven |

Each lives in `backend/src/lambdas/<name>/` with its own entry point. Business logic in `backend/src/features/` is imported by whichever Lambda needs it.

## Multi-Tenancy: The #1 Invariant

**EVERY** DDB query, EVERY route, EVERY service call MUST be scoped by `workspaceId`.

- JWT access token includes `workspaceId` (encoded at session start / workspace switch)
- Routes extract `workspaceId` from JWT (NEVER from URL params or body)
- DDB queries use `workspaceId` in the partition key or strict filter
- A user with workspace A's JWT MUST NOT access workspace B's data even if they pass `workspaceId=B` in URL

```typescript
// ✅ Correct
const { workspaceId } = req.auth; // from JWT, set by auth middleware

// ❌ Wrong — trusts client
const { workspaceId } = req.params;
```

**Test cross-workspace isolation on every new endpoint.**

## Pricing Tiers

| Tier | Price | Users | AI proposals/mo | Notes |
|------|-------|-------|-----------------|-------|
| Free | $0 | 1 | 3 (no AI drafting) | Pipeline, contacts, manual proposals |
| Solo | $49/mo | 1 | 25 | + AI drafting, follow-ups |
| Pro | $99/mo | 2 | 100 | + Voice memos, daily brief |
| Team | $199/mo | 5 (+$39/seat) | Unlimited | + Audit log, team views |

Tier gating goes through `requireTier(req.auth, 'pro')` middleware, never hardcoded in route bodies.

## Anti-Patterns: NEVER Use These

| Tempting | Use instead | Why |
|----------|-------------|-----|
| Stripe | Dodo Payments | MoR for global VAT |
| Clerk / NextAuth / Auth0 | Custom JWT | Locked |
| Prisma / Drizzle | AWS SDK DocumentClient | DDB doesn't fit ORMs |
| PostgreSQL / MySQL / Mongo | DynamoDB single-table | Locked |
| Next.js API routes / Server Actions | Express on Lambda | All backend is in `backend/` |
| Vercel | AWS Amplify | Locked |
| AWS Secrets Manager | Lambda env vars + GH Actions | Cost |
| AWS KMS for user creds | AES-256-GCM with master key in env | Cost |
| Sentry / Datadog | CloudWatch (for now) | Cost, simpler |
| LangChain / LlamaIndex / Vercel AI SDK | `@anthropic-ai/sdk` directly | No abstraction |
| bcrypt | argon2id | OWASP best practice |
| Express on EC2 | Express on Lambda | Serverless |
| Pusher / Ably / Socket.IO | API Gateway WebSocket | AWS-native |
| Twilio / SendGrid (transactional) | AWS SES | Cost |
| Cloudinary | S3 + CloudFront | Cost |
| `localStorage` for tokens | httpOnly secure cookies | Security |
| npm workspaces / monorepo | Two independent folders | Decided |
| Shared types package | Duplicate types between FE/BE | Decided |
| `<div>` for everything | Semantic HTML + `<Typography>` | See `code-quality-standards` |
| Raw text in `<div>`/`<span>` | `<Typography variant="...">` | See `code-quality-standards` |
| Files >300 lines | Split into modules | See `code-quality-standards` |
| `any` type / `@ts-ignore` | Proper typing | Strict TS |
| Console.log in commits | `logger.debug/info/warn/error` | See logger pattern |

## Layered Architecture (Backend)

Every backend feature follows this:

```
Express route → Controller → Service → Repository → DynamoDB
```

- **Routes** (`backend/src/lambdas/api/routes/<feature>.routes.ts`) — Express router setup
- **Controllers** (`backend/src/features/<feature>/<feature>.controller.ts`) — HTTP-aware; parse req, validate, call service, format response
- **Services** (`<feature>.service.ts`) — Business logic; auth-context-aware; call repository + other services
- **Repositories** (`<feature>.repository.ts`) — DDB queries only; no business logic; returns typed entities

**Why:** testable layers, swappable storage (if needed), no business logic in HTTP handlers.

## Universal Standards

### IDs
Prefixed ULIDs: `usr_01H8X3V...`, `deal_01H8Y...`, `ws_01H8Z...`, `prop_01H9A...`. Use `ulid` package. Scannable in logs.

### Money
**Always integer cents.** Never floats. `$49.00` = `4900`. Multiply/divide at render time only.

### Dates
**ISO 8601 UTC strings** stored and transmitted. Convert to user locale on render only. `date-fns-tz` for client-side conversion.

### Pagination
Cursor-based: `{ items, nextCursor }`. Cursor is base64-encoded `LastEvaluatedKey` from DDB. Never page numbers. Default `limit=50`, max `200`.

### API Response Envelope
Every endpoint returns one of:
```json
{ "success": true, "data": {...} }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "...", "details": {...} } }
```

### Error Codes (stable, client-checkable)
- `AUTHENTICATION_REQUIRED`, `INVALID_CREDENTIALS`, `AUTHORIZATION_DENIED`
- `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`
- `TIER_LIMIT_REACHED`, `RATE_LIMITED`
- `EXTERNAL_SERVICE_ERROR`, `INTERNAL_ERROR`

### Env Config
One `env.ts` file per project (frontend, backend). Zod-validated at boot. App crashes on missing/malformed required vars. No `process.env.X` scattered through code.

```typescript
// backend/src/lib/env.ts
import { z } from 'zod';

const schema = z.object({
  STAGE: z.enum(['dev', 'staging', 'prod']),
  MAIN_TABLE: z.string().min(1),
  JWT_PRIVATE_KEY: z.string().min(1),
  JWT_PUBLIC_KEY: z.string().min(1),
  MASTER_ENCRYPTION_KEY: z.string().length(44), // base64(32 bytes)
  ANTHROPIC_API_KEY: z.string().startsWith('sk-ant-'),
  DODO_API_KEY: z.string().min(1),
  DODO_WEBHOOK_SECRET: z.string().min(1),
  DEEPGRAM_API_KEY: z.string().min(1),
  SUPERADMIN_USER_IDS: z.string().transform(s => s.split(',').filter(Boolean)),
  APP_URL: z.string().url(),
  API_URL: z.string().url(),
});

export const env = schema.parse(process.env);
```

Backend Lambdas load via GitHub Actions → Lambda env vars. Frontend via Amplify env vars (only `NEXT_PUBLIC_*` reach the client).

## Security Non-Negotiables

1. **All secrets in Lambda env vars** (set by GitHub Actions from GH secrets). NEVER in code or git.
2. **Per-user credentials AES-256-GCM encrypted** with master key in env var before DDB write. See `integrations` skill.
3. **httpOnly + Secure + SameSite=Lax cookies** for refresh tokens. Access tokens in memory only.
4. **JWT verify on every authenticated route** (no exceptions).
5. **Workspace scoping on every query.**
6. **Zod validation on every input** — body, query, params, headers.
7. **Rate limiting** — auth (5/15min), AI (per-tier quota), public (10/min/IP).
8. **CORS:** Amplify domain only (`https://app.<domain>.com`, `https://admin.<domain>.com`).
9. **Log masking** — sensitive fields auto-redacted by logger. See `building-backend`.
10. **CSP headers** to prevent XSS exfiltration.
11. **HTTPS only.** No HTTP.
12. **Audit-log all superadmin actions.** And every critical user action (see feature 29).

## Superadmin Portal

- Same Next.js app, route group `(admin)` → `/admin/*`
- Middleware blocks unless `userId ∈ env.SUPERADMIN_USER_IDS`
- After login, `/api/auth/me` returns `isSuperAdmin: boolean`; client redirects to `/admin` if true (with override option to view normal app)
- All write actions require re-entering password (defense in depth)
- All admin actions audit-logged with `actor.type = 'superadmin'`
- Separate `/api/admin/*` routes with strict authorization middleware
- v1 scope: read + toggles only; impersonation deferred to v2

See feature spec `docs/features/31-superadmin-portal.md`.

## PWA from Start

Day-1 requirements:
- Web app manifest (`frontend/public/manifest.json`) — name, icons (192/512/maskable), theme color, standalone display
- Service worker via `next-pwa` (Workbox under the hood)
- Cache strategies:
  - Static assets: cache-first
  - API GETs: stale-while-revalidate
  - API mutations: network-only
- Offline fallback page (useful UI)
- Custom install prompt
- Push notifications via Web Push API (VAPID keys in Lambda env vars)

See `building-frontend` skill for the setup.

## Performance Budgets

- API endpoint p95: <500ms (excl. AI calls)
- AI Haiku p95: <2s
- AI Sonnet p95: <15s
- FCP: <1.5s on 3G
- DDB single-item read: <20ms
- WebSocket broadcast: <2s end-to-end
- Lambda cold start (api): <800ms

## Cost Guardrails (Solo Founder Budget)

- DDB on-demand: ~$50/mo at 100 users
- Lambda: ~$30/mo at 100 users
- AI: biggest line item — ALWAYS use prompt caching, default to Haiku
- SES: $0.10/1000 emails — negligible
- CloudWatch logs: 30-day retention (90 for security/audit)
- Set billing alarms at $50, $100, $200/month

## When to Read Other Skills

| Task | Read |
|------|------|
| Any code change | `project-conventions` + `code-quality-standards` |
| Frontend/component/page/PWA | `building-frontend` |
| API endpoint, Lambda, service | `building-backend` |
| Designing/querying DDB | `dynamodb-modeling` |
| Login/signup/JWT/sessions | `auth-implementation` |
| Anthropic API / AI feature | `ai-features` |
| WebSocket / real-time | `realtime-features` |
| Dodo/IMAP/OAuth/Slack/SES | `integrations` |
| Tests / "done" / QA | `testing-discipline` |

## Spec Files Reference

`docs/` contains the project spec — read the feature's spec before coding:

- `docs/saas-locked-spec.md` — Master locked spec
- `docs/app-structure.md` — Information architecture
- `docs/features.md` — Feature inventory + tier matrix
- `docs/screens/` — 22 screen specs
- `docs/features/` — 30+ feature specs (incl. 31 superadmin portal)

## Workflow Discipline

1. Read `project-conventions` + `code-quality-standards`
2. Read the feature spec in `docs/features/`
3. Read the screen spec in `docs/screens/` (if UI)
4. State assumptions explicitly
5. Build using layered architecture
6. Run acceptance criteria checklist before "done"
7. Manual test happy path
8. Commit with Conventional Commits (`feat:`, `fix:`, `chore:`, `refactor:`)

## When in Doubt

- Ask before adding a dependency
- Ask before deviating from spec
- Ask before changing pricing/tier/gating logic
- Default to simpler; complexity is the enemy at this stage
