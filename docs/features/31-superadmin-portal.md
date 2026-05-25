# Feature 31: Superadmin Portal

**Category:** Admin / Internal Tools
**Tier availability:** N/A (superadmin allowlist via env var, not user-purchasable)
**Status:** v1 (read + safe toggles; no impersonation)
**Build sprint:** Sprint 26
**Related screens:** Admin Overview, Admin Workspaces, Admin Workspace Detail, Admin Users, Admin User Detail, Admin Audit, Admin Settings (to be added under `/screens/`)
**Dependencies:** Feature 01 (auth), 03 (workspaces), 24 (team), 25 (billing), 29 (audit logging)

---

## Overview

Internal-only portal for the founder (and trusted operators) to view and operate on the system. Lives at `/admin/*` in the same Next.js app. Access is gated by an env var allowlist (`SUPERADMIN_USER_IDS`) — there is no UI to grant superadmin; it's an out-of-band deploy operation. v1 is deliberately scoped to read-only + a small set of safe toggles. No impersonation, no destructive deletes, no payment edits, no data export — those route through the AWS console or direct DDB for v1, and graduate to UI in v2 only once usage patterns are clear.

The portal exists because operating a SaaS without admin visibility is unsustainable past ~10 customers. The founder needs to investigate "why didn't this user receive the welcome email," "did the Dodo webhook fire," "is workspace X having issues." Without this, every support ticket requires manual DDB queries.

## Goals

- **Primary:** Founder can investigate any customer issue without running ad-hoc DDB queries
- **Secondary:** Audit-logged visibility into who-did-what for compliance
- **Tertiary:** Foundation that v2 extends with impersonation, refunds, account management
- **Non-goal v1:** Self-service support tools for non-founders (e.g., customer success hires) — defer until there's a second human in the loop

## Differentiation

Most SaaS at this stage either has nothing (founder runs SQL) or over-engineered admin (full RBAC, multi-role, audit dashboards). v1 is intentionally minimal: one role (superadmin), allowlist enforcement, every write re-authed, no impersonation. The discipline avoids the "admin portal becomes the most-customized part of the codebase" trap.

## User Stories

**As the founder (superadmin):**
- I want to see total workspaces, users, MRR at a glance — to know the business is healthy
- I want to find a specific workspace by email/name/ID — to investigate a support ticket
- I want to see one user's full session history — to debug a "I got logged out randomly" report
- I want to see all events from one workspace's audit log — to understand what they did before contacting support
- I want to suspend a workspace temporarily — to handle abuse or non-payment
- I want to resend a verification email for a stuck user — without making them re-signup
- I want a record of every admin action I take — for my own forensic memory and future hires
- I want to be sure that even if my JWT leaks, an attacker can't access admin without my password

**As a future second operator (post-launch):**
- I want to do all of the above without needing AWS console access (in v2 when role expands)

## v1 Scope (Locked)

### What v1 DOES
- Login as superadmin → redirect to `/admin` instead of `/dashboard`
- Read-only views: overview metrics, workspace list/detail, user list/detail, global audit log, own admin settings
- Safe toggles (each requires password re-auth before write):
  - Suspend / unsuspend a workspace
  - Lock / unlock a user account
  - Force password reset (sends reset email to user)
  - Resend email verification (re-sends verification link to user)
- Every action audit-logged with `actorType: 'superadmin'`
- Login from new IP / device triggers an email notification to the superadmin themselves

### What v1 DOES NOT
- Impersonate a user ("login as" / view-as) — deferred to v2
- Edit any user/workspace data (name, email, subscription, etc.) — direct DDB for now
- Delete workspaces / users — direct DDB for now
- Refund / adjust payments — Dodo dashboard
- Issue credits, comp accounts, or extend trials — Dodo dashboard
- Kill active sessions — deferred to v2
- Email blast users — deferred indefinitely
- Feature flag toggles — deferred (no feature flag system in v1; see `skills/dynamodb-modeling/SKILL.md`)
- Bulk operations on multiple workspaces — v2
- Export to CSV / Excel — v2

### v2 hooks (designed, not built)
- Impersonation: requires architectural changes (impersonation token in JWT with shorter expiry, banner in UI, all writes audit-logged with `impersonatedBy`)
- Edit/delete: requires careful think-through on cascade behavior

## Detailed Behavior

### Login Flow (no change from regular user, just different redirect)

1. Superadmin enters credentials at `/login` (same form as everyone)
2. Backend `auth.service.login()` checks credentials
3. If valid, backend determines `isSuperAdmin`:
   ```typescript
   const isSuperAdmin = env.SUPERADMIN_USER_IDS.includes(user.userId) || user.isSuperAdmin === true;
   ```
4. Access token JWT includes `sa: true` claim
5. Response includes `user.isSuperAdmin: true`
6. Frontend redirects: `router.push('/admin')` instead of `/dashboard`
7. New login from previously-unseen IP for this superadmin: email notification fired (`auth.superadmin_login_new_device`)

Override: superadmin can navigate to `/dashboard` manually if they want to test the regular app — both `(app)` and `(admin)` route groups are accessible to them.

### Authorization (every admin request, every time)

Every `/admin/*` page and every `/api/admin/*` endpoint enforces in three layers:
1. **JWT must be valid** (auth middleware — same as regular routes)
2. **`req.auth.isSuperAdmin === true`** in JWT claims
3. **`env.SUPERADMIN_USER_IDS.includes(req.auth.userId)`** — env var is the source of truth; JWT claim alone is not trusted

If any layer fails: `403 AUTHORIZATION_DENIED`. Audit log entry written for the attempt (`admin.access_denied`).

```typescript
// backend/src/lambdas/api/middleware/requireSuperAdmin.ts
import type { Request, Response, NextFunction } from 'express';
import { env } from '@/lib/env';
import { AuthorizationError } from '@/lib/errors';
import { auditService } from '@/features/audit/audit.service';

export async function requireSuperAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth.isSuperAdmin || !env.SUPERADMIN_USER_IDS.includes(req.auth.userId)) {
    await auditService.log({
      userId: req.auth.userId,
      workspaceId: req.auth.workspaceId,
      type: 'admin.access_denied',
      metadata: { path: req.path, method: req.method },
    });
    return next(new AuthorizationError('Superadmin required'));
  }
  next();
}
```

### Re-Auth for Write Actions

Every write action in the admin portal requires the superadmin to re-enter their password in a modal before the action fires. Reasons:
- Defense in depth: even if attacker has access token, they don't have password
- Mental friction prevents accidental destructive clicks
- Audit log can include "re-auth confirmed at HH:MM"

```typescript
// Pattern: every admin write endpoint accepts a password field
async confirmPasswordAndAct(req: Request, res: Response, next: NextFunction) {
  try {
    const { password, ...payload } = req.body;
    await authService.confirmPassword(req.auth, password);
    await adminService.doTheThing(req.auth, payload);
    return ok(res, { success: true });
  } catch (err) { next(err); }
}
```

Re-auth is required for every write — no "trust for 5 minutes" mode. Friction is the feature.

### Admin Overview (`/admin`)

Top-level metrics + recent activity feed. Loads in <2s even at 1000+ workspaces by reading **cached daily aggregates**, not real-time counts.

**Sections:**
- Hero metrics: Total Workspaces (active / suspended / trial), Total Users, MRR estimate (sum of active subscriptions × tier price), Pending Verifications (users with `emailVerified: false` >24h old)
- Last 7 days signups (line chart from Recharts; daily counts)
- Last 7 days revenue (line chart; daily Dodo-paid invoices summed)
- Recent Activity Feed: last 50 high-priority audit events across the system (cross-workspace), filtered to: `auth.login_failed` >5 in 15min, `dodo.payment_failed`, `dodo.subscription_canceled`, `admin.*`, `integration.error` 5+ consecutive failures
- Tile: "Pending Issues" — users with verification overdue, workspaces with payment failures, integrations stuck >24h

### Workspaces List (`/admin/workspaces`)

Paginated list (cursor-based, 50/page). Search by workspace name, owner email, workspace ID. Filters: tier (free/solo/pro/team), status (active/suspended), created date range, has connected integrations.

Each row shows: workspace name, owner email, tier, status, created date, MRR, total users, last activity. Click → workspace detail.

Tier counts shown as filter chips at top: `Free 123 · Solo 45 · Pro 22 · Team 8 · Suspended 3`.

### Workspaces Detail (`/admin/workspaces/[id]`)

All read-only except two safe actions (each re-authed).

**Sections:**
- Header: name, owner avatar/email, tier badge, status badge
- Quick actions (re-auth required): `Suspend workspace` / `Unsuspend workspace`
- Summary card: created date, MRR, Dodo customer ID, Dodo subscription ID, current period end
- Members table: name, email, role, joined date, last login. Click member → user detail
- Subscription history (from DDB)
- Integration health: Gmail, Calendar, Slack, Dodo — connected/disconnected, last success, consecutive failures
- Audit log (last 100 events for this workspace; link to full filter)
- AI usage (current month + last month): proposals, follow-ups, voice memos, $ spend

**Suspend behavior:**
- Sets `workspace.status = 'suspended'` and `suspendedAt`, `suspendedBy`, `suspendReason`
- All members of the workspace get logged out next time their access token expires (15 min max delay)
- Subsequent logins are blocked with a clear error: "Your workspace has been suspended. Contact support."
- API rejects all `workspaceId`-scoped requests with `403 WORKSPACE_SUSPENDED`
- Does NOT delete data
- `Unsuspend` reverses the toggle

### Users List (`/admin/users`)

Same shape as workspaces list. Search by email, user ID, name. Filters: emailVerified yes/no, lockedUntil > now, isSuperAdmin, signup date range.

Each row: avatar, name, email, workspaces count, last login, status (active/locked/unverified).

### User Detail (`/admin/users/[id]`)

**Sections:**
- Header: avatar, name, email, status
- Quick actions (re-auth required):
  - `Lock account` / `Unlock account` (sets `lockedUntil = now + 100y` to lock; clears to unlock)
  - `Force password reset` (sends reset email; expires existing sessions on next refresh)
  - `Resend verification email` (only if `emailVerified === false`)
- Summary: signup date, email verified status, lastLogin, isSuperAdmin flag
- Workspaces this user belongs to (with role in each)
- Active sessions table: device, IP, country (from IP — best-effort), last activity, created at. Read-only in v1 — no kill session button.
- Login history (last 30 days, from audit log): timestamp, IP, success/failure, userAgent
- Audit log entries where `actor.userId === <userId>` (last 100)

### Global Audit Search (`/admin/audit`)

Cross-workspace audit log search. Backed by GSI8 (by type) and GSI9 (by entity).

Filters:
- Event type (multi-select; from REALTIME_EVENTS + admin actions)
- Actor (search by email or user ID)
- Workspace (search by name or ID)
- Date range
- `actorType` (user / superadmin / system)

Result: paginated table with timestamp, actor, workspaceId, eventType, entityType, entityId, metadata preview (JSON). Click row → modal with full metadata.

Export to CSV is v2; in v1 you can query DDB directly.

### Admin Settings (`/admin/settings`)

Separate from regular Settings. Contents:
- View who else is currently in `SUPERADMIN_USER_IDS` env (read from a `GET /admin/system/superadmins` endpoint that reads env and returns user emails)
- View current system stage (`dev` / `staging` / `prod`)
- View deployed backend version + git SHA (read from `process.env.GIT_SHA` injected at deploy)
- Health check status: DDB reachable, EventBridge reachable, SES reachable

Adding/removing superadmins is an out-of-band deploy (update GitHub Actions secret + redeploy). v1 does not have a UI for this on purpose.

## Acceptance Criteria

- [ ] Superadmin login → redirected to `/admin` (not `/dashboard`)
- [ ] Regular user navigating to `/admin/*` URL → redirected to `/dashboard` (frontend) + API returns 403 (backend)
- [ ] User with `sa: true` in JWT but **not** in `env.SUPERADMIN_USER_IDS` → still rejected with 403 (env var is source of truth)
- [ ] All `/admin/*` routes require password re-auth before any write action
- [ ] Every admin write action produces an audit log entry with `actorType: 'superadmin'`
- [ ] Login from a new IP for a superadmin user → email notification sent within 1 minute
- [ ] Workspace suspend → members see logout within 15 minutes; all API requests scoped to that workspace return 403
- [ ] Workspace unsuspend → members can log back in immediately; API requests work again
- [ ] Force password reset → user receives email; existing sessions invalidated
- [ ] Resend verification → user receives new verification email; old token invalidated
- [ ] User lock → user cannot log in; error message clear; unlock reverses
- [ ] `/admin` overview loads in <2s with 1000 fixture workspaces
- [ ] Workspace search returns results in <500ms p95
- [ ] User search returns results in <500ms p95
- [ ] Audit search by type returns results in <1s p95
- [ ] All admin actions impossible from a regular user account (penetration-test mindset)

## API Contracts

All endpoints prefixed `/admin/*`, all require both `authenticate` and `requireSuperAdmin` middleware.

```
GET /admin/overview
Response: {
  workspaces: { total, active, suspended, byTier: {free,solo,pro,team} },
  users: { total, verified, unverified, lockedNow },
  mrrEstimate: number (cents),
  pendingIssues: [{ type, count, link }],
  recentSignups: [{ date, count }],     // last 7 days
  recentRevenue: [{ date, amount }],    // last 7 days
  recentActivity: [{ ...auditLogEntry }] // last 50 high-priority events
}

GET /admin/workspaces?q=&tier=&status=&cursor=&limit=50
Response: { items: [WorkspaceListItem[]], nextCursor }

GET /admin/workspaces/:id
Response: { workspace, owner, members, subscription, integrations, recentAudit, aiUsage }

POST /admin/workspaces/:id/suspend
Body: { password, reason }
Response: 200 { suspended: true }
Errors: 401 if password wrong, 403 if not superadmin

POST /admin/workspaces/:id/unsuspend
Body: { password }
Response: 200 { suspended: false }

GET /admin/users?q=&verified=&locked=&cursor=&limit=50
Response: { items: [UserListItem[]], nextCursor }

GET /admin/users/:id
Response: { user, workspaces, activeSessions, loginHistory, recentAudit }

POST /admin/users/:id/lock
Body: { password, reason }
Response: 200

POST /admin/users/:id/unlock
Body: { password }
Response: 200

POST /admin/users/:id/force-password-reset
Body: { password }
Response: 200

POST /admin/users/:id/resend-verification
Body: { password }
Response: 200

GET /admin/audit?type=&actor=&workspace=&from=&to=&actorType=&cursor=&limit=50
Response: { items: [AuditLogEntry[]], nextCursor }

GET /admin/system/superadmins
Response: { superadmins: [{ userId, email }], stage, gitSha }

GET /admin/system/health
Response: { ddb: 'ok', eventbridge: 'ok', ses: 'ok', anthropic: 'ok' }
```

## Data Model

No new entities — superadmin portal reads existing entities.

**Daily aggregates** (for fast `/admin/overview` load):

```
PK: ADMIN_AGGREGATE
SK: DAILY#<YYYY-MM-DD>
Attributes:
  - signupsCount: number
  - revenueCents: number
  - activeWorkspaces: number
  - newWorkspaces: number
  - churned: number
  - generatedAt: ISO timestamp
TTL: 90 days
```

Populated by a daily scheduled job that runs at 00:05 UTC and computes the previous day's aggregates. Live numbers for today are computed on-demand (small DDB queries scoped by date).

**Superadmin device tracking** (for new-device notification):

```
PK: USER#<userId>
SK: ADMIN_DEVICE#<ipHash>
Attributes:
  - ipHash: sha256(IP)
  - firstSeenAt: ISO
  - lastSeenAt: ISO
  - userAgent: string
TTL: 365 days
```

On login, check if this IP hash exists for the user. If not, fire `auth.superadmin_login_new_device` event → email notification.

**Audit log additions:**

New event types under `admin.*` namespace:
- `admin.access_denied`
- `admin.workspace_viewed`, `admin.user_viewed` (high-volume — log selectively, only for sensitive details)
- `admin.workspace_suspended`, `admin.workspace_unsuspended`
- `admin.user_locked`, `admin.user_unlocked`
- `admin.force_password_reset`
- `admin.resend_verification`
- `admin.audit_searched` (when searching audit log — meta-audit)

## Edge Cases

- **Superadmin removed from env mid-session:** their next refresh fails server-side check; access token still has `sa: true` for up to 15 min — server rejects on every request despite JWT claim because env is source of truth
- **Two superadmins suspending same workspace simultaneously:** idempotent — second one succeeds with no-op, audit log shows both attempts
- **Force password reset on a user who's currently logged in:** their access token works until expiry (15 min max); refresh fails; they're forced to log in with new password
- **Resend verification when user already verified:** endpoint returns 400 with clear error
- **Workspace suspended while owner is mid-payment-flow with Dodo:** Dodo webhook still fires; we accept the payment but workspace remains suspended (don't auto-unsuspend on payment)
- **Lock account on the superadmin themselves:** allowed but immediately locks them out — they need another superadmin or env-var allowlist + DDB unlock to recover. Document this clearly in admin UI as a warning.
- **`SUPERADMIN_USER_IDS` env empty or malformed:** Zod validation in `env.ts` rejects boot; Lambda fails to start; CloudWatch alarm fires
- **Superadmin login from Tor/VPN exit node:** new-device email fires every time (intentional — alert noise is acceptable for security)

## Real-time

`admin` channel — superadmin-only. Subscribed automatically when entering any `/admin/*` page.

Events broadcast to this channel:
- `admin.live_signup` — new user just signed up (overview updates)
- `admin.live_payment` — Dodo invoice paid
- `admin.live_payment_failed` — Dodo invoice failed
- `admin.live_error` — high-severity errors detected (5+ consecutive integration failures, etc.)

Authorization: `$default` WebSocket handler checks `connection.isSuperAdmin === true` before allowing subscription to `admin` channel.

## Testing Steps

### Test 1: Superadmin login redirect
1. Setup: Add user `usr_test_superadmin` to `SUPERADMIN_USER_IDS` env, redeploy backend
2. Action: Login at `/login` with that user's credentials
3. Expected: Redirected to `/admin`, sees overview, `isSuperAdmin: true` in user object

### Test 2: Regular user blocked
1. Setup: Login as regular user
2. Action: Navigate directly to `/admin/workspaces`
3. Expected: Redirected to `/dashboard` (frontend layout) AND `GET /admin/workspaces` returns 403 if attempted directly

### Test 3: Env var is source of truth
1. Setup: User has `isSuperAdmin: true` in DDB but is NOT in `env.SUPERADMIN_USER_IDS`
2. Action: Login, try to access `/admin/*` endpoint
3. Expected: 403 — env wins over DDB flag

### Test 4: Re-auth required for write
1. Setup: Logged in as superadmin
2. Action: Click "Suspend workspace" without entering password
3. Expected: Modal blocks action, password field required; submit without password fails client-side; submit with wrong password fails 401; correct password fires the suspend

### Test 5: Audit log captures admin actions
1. Setup: Logged in as superadmin
2. Action: Suspend a workspace
3. Expected: Audit log query for `type: admin.workspace_suspended` returns entry with `actorType: 'superadmin'`, target workspace ID, timestamp, IP

### Test 6: New device email
1. Setup: Login as superadmin from IP A (recorded). Then login from IP B.
2. Action: Login from IP B
3. Expected: Email "New device login detected" arrives to superadmin's email within 60s

### Test 7: Workspace suspension cascades
1. Setup: Workspace W1 has user U1 logged in with valid access token
2. Action: Suspend W1
3. Expected: U1's next refresh (within 15 min) fails; U1 sees "Your workspace has been suspended"; all U1's API requests return 403

### Test 8: Performance at scale
1. Setup: Seed DDB with 1000 workspaces, 5000 users, 50000 audit log entries
2. Action: Load `/admin` overview
3. Expected: First contentful paint <2s; full render <3s

## Performance Targets

- `/admin` overview: TTI <2s at 1000 workspaces
- Workspace search p95: <500ms
- User search p95: <500ms
- Audit search by type p95: <1s
- Audit search by entity p95: <1s
- Daily aggregates job: completes in <5 min
- New-device email: fires within 60s of login

## Security Non-Negotiables

1. **Env var allowlist is source of truth.** JWT `sa: true` claim is verified against env on every request. Never trust JWT alone.
2. **Re-auth password before every write action.** No timed grace period.
3. **All admin actions audit-logged** with `actorType: 'superadmin'` and full metadata.
4. **New-device emails** notify superadmin of any login from unseen IP.
5. **No impersonation in v1.** Cannot view-as-user.
6. **No data deletion via UI.** Direct DDB only.
7. **No data export via UI.** Direct DDB query only.
8. **WebSocket `admin` channel** is authorized server-side, not client-trusted.
9. **`/admin/*` routes** never accessible without both layers (JWT + env allowlist).
10. **Failed admin actions logged with high priority** — alerts on `admin.access_denied` >3 attempts in 5 min.

## Out of Scope (v2+)

- Impersonation / view-as-user
- Edit any user/workspace data via UI
- Delete users / workspaces via UI
- Issue refunds / credits / comp accounts
- Bulk operations (suspend N workspaces, email N users)
- CSV / Excel export
- Feature flag toggles UI
- Multi-role admin (support agent vs. founder)
- IP allowlist for admin access
- 2FA enforcement for superadmin (recommended in v2)
- Session kill (revoke specific session)
- Real-time admin chat / notes per workspace

## Notes

- The portal is intentionally boring. It exists to operate the business, not to look cool.
- Resist the temptation to add features here. Every admin action you add becomes one you maintain. Direct DDB queries are fine for one-off operations.
- The frontend lives in `frontend/src/app/(admin)/` route group. The backend lives in `backend/src/features/admin/` + routes in `backend/src/lambdas/api/routes/admin.routes.ts`.
- Re-auth pattern is shared with regular Settings → Profile (changing email/password). Use the same modal component if it exists by Sprint 26; otherwise build it here and refactor when needed.
- The new-device email is the only proactive security signal in v1. Don't skip it.
- After this feature ships, document the operational runbook: "How to suspend a workspace," "How to investigate a failed login report," "How to add a new superadmin (env var + redeploy)." Put under `docs/runbooks/`.
- Reference: Linear, Pylon, and Stripe Atlas all have similar minimal admin portals. Stripe Atlas specifically has the right tone — utilitarian, dense, fast.
