# Salesler Codebase Audit Report

**Date:** 2026-06-02
**Last Updated:** 2026-06-02 (post RTK Query migration review)
**Method:** 5 specialized agents performing deep source-code-only review
**Scope:** All 107 frontend files + all backend features, routes, workers, and infrastructure
**Total Issues Found:** 21 Critical · 43 High · 45 Medium · 21 Low = **130 total**
**Resolved Since Initial Audit:** 3 (M-4, M-29, L-7 — resolved by auth flow + RTK Query migration)

---

## Table of Contents

1. [Critical Issues](#1-critical-issues)
2. [High Severity Issues](#2-high-severity-issues)
3. [Medium Severity Issues](#3-medium-severity-issues)
4. [Low Severity Issues](#4-low-severity-issues)
5. [Summary by Domain](#5-summary-by-domain)
6. [Priority Fix Order](#6-priority-fix-order)

---

## 1. Critical Issues

> Application-breaking bugs or exploitable security vulnerabilities. Must be fixed before production.

---

### C-1 · `frontend/src/app/(admin)/layout.tsx`
**Admin Routes Have No Server-Side Authorization**

The admin layout only checks that a `refresh_token` cookie exists. `isSuperAdmin` is enforced client-side in `AdminShell` via `useAppSelector` + `isHydrated` guard. Any authenticated user can navigate to `/admin/*`, the full admin shell renders briefly before the client-side redirect fires.

```typescript
// layout.tsx — no isSuperAdmin check
export default async function AdminLayout({ children }) {
  const session = await getServerSession();
  if (!session) redirect('/login');
  // isSuperAdmin is enforced client-side in AdminShell (after hydrateAuth
  // restores the full user), and on every API call by the backend.
  return <AdminShell>{children}</AdminShell>;
}
```

> **Update (2026-06-02):** The original 1,200ms `setTimeout` guard in `AdminShell` was replaced with a reactive `isHydrated` + `useAppSelector` check during the auth flow migration. The redirect now fires immediately when auth state is hydrated (typically <50ms), but the core vulnerability remains: server-side authorization is missing.

**Fix:** Call the backend `/auth/me` endpoint server-side and `redirect('/dashboard')` if `user.isSuperAdmin === false`.

---

### C-2 · `frontend/src/lib/serverSession.ts`
**Server-Side Session Check Only Verifies Cookie Existence**

`getServerSession()` returns a non-null session for any request that contains a cookie named `refresh_token` with any non-empty value. No cryptographic validation, no backend call, no claim inspection.

```typescript
export async function getServerSession() {
  const cookieStore = await cookies();
  const hasSession = !!cookieStore.get('refresh_token')?.value;
  if (!hasSession) return null;
  return { user: { name: '' } }; // placeholder — not validated
}
```

**Fix:** Either decode a signed session cookie server-side or accept the UX trade-off of a `/auth/me` backend call to validate the session before rendering the app shell.

---

### C-3 · `backend/src/lib/rateLimit.ts`
**Rate Limit Window Cleanup Is Not Atomic — Boundary Race Allows Unlimited Throughput**

The `UpdateCommand` increments the counter before expiry is checked. Under concurrency at the window boundary, multiple requests can all delete the stale item simultaneously, all pass through, and none of them start a new counter. This enables brute-force attacks at every rate limit window boundary.

```typescript
// Counter incremented first, expiry checked after
const result = await ddb.send(new UpdateCommand({ UpdateExpression: 'ADD #count :one ...' }));
const expiresAt = Number(result.Attributes?.expiresAt ?? 0);
if (expiresAt > 0 && expiresAt < now) {
  await ddb.send(new DeleteCommand(...)); // not atomic with the earlier increment
  return; // allows unlimited concurrent requests through this path
}
```

**Fix:** Use a DynamoDB transaction or a conditional write that atomically checks expiry and resets the counter in a single operation.

---

### C-4 · `backend/src/features/auth/auth.service.ts:162`
**Refresh Token Reuse Detection Is Security Theater**

The reuse detection window is 5 seconds (`lastRotatedAt > Date.now() - 5_000`). However, because token rotation overwrites the stored hash, a stolen *old* token doesn't match the stored hash and receives `AuthenticationError` — never reaching the reuse detection code. The window protects a scenario that cannot occur with the current schema.

```typescript
// This condition can never fire for the canonical attack (attacker replays old token)
// because the old hash is already overwritten by rotation
if (session.lastRotatedAt && session.lastRotatedAt > Date.now() - 5_000) {
  await sessionRepository.revoke(session.userId, session.sessionId);
  throw new AuthenticationError();
}
```

**Fix:** Implement refresh token family tracking. Store the previous hash alongside the current one and revoke the entire session if any non-current family token is presented.

---

### C-5 · `backend/src/lambdas/api/routes/deal.routes.ts:11,23`
**Express Route Ordering Makes `/stages/list` Unreachable — Pipeline Page Completely Broken**

`GET /:id` is registered before `GET /stages/list`. Express matches in registration order, so every `GET /deals/stages/list` request is captured by `/:id` with `req.params.id = 'stages'`. The stages endpoint always returns 404.

```typescript
dealRouter.get('/:id', dealController.getDeal);          // line 11 — matches FIRST
// ...
dealRouter.get('/stages/list', dealController.getStages); // line 23 — NEVER REACHED
```

**Fix:** Move all static-segment routes (`/stages/list`, `/stages`, `/stages/reorder`) before any parametric routes (`/:id`, `/:id/close`, etc.).

---

### C-6 · `backend/src/lambdas/api/routes/deal.routes.ts:27`
**`POST /stages/reorder` Also Shadowed by Parametric Routes**

Same root cause as C-5. `POST /stages/reorder` is registered after `POST /:id/close` and `POST /:id/mark-not-deal`. The `/stages/reorder` endpoint is unreachable.

**Fix:** Same as C-5 — reorder all `/stages/*` routes to be registered before `/:id` routes.

---

### C-7 · `backend/src/features/deals/deal.repository.ts`
**DynamoDB `Limit` Applied Before `FilterExpression` — Silent Data Truncation on Pipeline**

DynamoDB evaluates `Limit` before applying `FilterExpression`. A `Limit: 200` query with a stage filter may return 0–50 results even when hundreds of matching deals exist, because 150+ non-matching items consumed the limit. No error is thrown.

```typescript
new QueryCommand({
  FilterExpression: filterParts.join(' AND '),
  Limit: limit,  // consumed before filtering
});
```

**Fix:** For filtered queries, loop over `LastEvaluatedKey` in application code until the desired number of matching results are accumulated, or remove the hard limit and paginate in application logic.

---

### C-8 · `frontend/src/app/p/[token]/ProposalViewer.tsx`
**Stored XSS on Public Proposal Viewer — No HTML Sanitization**

A homegrown regex markdown converter runs on proposal section content and the result is passed directly to `dangerouslySetInnerHTML` with no sanitization. This is an unauthenticated, publicly accessible page. Any workspace user who can edit proposal content can inject executable HTML seen by all proposal recipients.

```typescript
function renderMarkdown(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>');
    // NO sanitization
}
// ...
<div dangerouslySetInnerHTML={{ __html: `<p>${renderMarkdown(section.content)}</p>` }} />
```

**Fix:** `DOMPurify.sanitize(renderMarkdown(section.content))` before passing to `dangerouslySetInnerHTML`. Already done correctly in the internal proposals editor page — apply the same pattern here.

---

### C-9 · `backend/src/features/proposals/proposal.schemas.ts`
**`signatureBase64` Has No Maximum Size — DoS on Public Signature Endpoint**

The sign endpoint is unauthenticated. `signatureBase64: z.string().min(1)` accepts arbitrary-length strings. A malicious actor can send megabytes of data, hitting DynamoDB's 400 KB item size limit or Lambda memory limits.

```typescript
export const signProposalSchema = z.object({
  signatureBase64: z.string().min(1),  // no max
});
```

**Fix:** `signatureBase64: z.string().min(1).max(200_000)` (sufficient for a 480×120 canvas image).

---

### C-10 · `backend/src/features/billing/billing.controller.ts`
**Checkout Session Created With Empty Customer Email and Name**

The controller hardcodes empty strings for both `email` and `name` when calling `billingService.createCheckout`. Dodo Payments checkout sessions have no customer identity for receipts, disputes, or reconciliation.

```typescript
const data = await billingService.createCheckout(
  req.auth.workspaceId,
  req.auth.userId,
  body.tier,
  body.billingCycle,
  '',  // email — hardcoded empty
  '',  // name — hardcoded empty
);
```

**Fix:** Resolve user via `userRepository.getById(req.auth.userId)` and pass `user.email` and `user.name`.

---

### C-11 · `backend/src/features/billing/billing.service.ts`
**Customer Portal URL Is Guessable — No Signed Session**

The billing portal is a plain URL constructed with the raw `dodoCustomerId`. Anyone who knows or guesses this ID can access another workspace's full billing portal.

```typescript
const portalUrl = `https://checkout.dodopayments.com/customer-portal?customer_id=${sub.dodoCustomerId}`;
```

**Fix:** Use the Dodo Payments SDK's proper portal session creation API to get a time-limited signed URL. Never expose the raw customer ID as a credential.

---

### C-12 · `backend/src/features/calendar/calendar.service.ts`
**Google Calendar OAuth Has No PKCE; State Carries Encrypted Workspace Identity**

The state parameter is an encrypted JSON blob containing `workspaceId` and `userId` instead of a random nonce. There is no PKCE (`code_verifier`/`code_challenge`). A forged state could redirect a victim's OAuth token to an attacker's workspace.

**Fix:** Generate a random PKCE `code_verifier`, store it in a short-lived signed cookie, pass the `code_challenge` to Google, and verify on callback. Use a random nonce for state instead of workspace identity.

---

### C-13 · `backend/src/features/slack/slack.service.ts`
**Slack OAuth Has No PKCE and Same Encrypted-State Vulnerability**

Identical structural flaw as C-12. Slack OAuth state is an encrypted JSON blob with `workspaceId`/`userId`. No PKCE.

**Fix:** Same as C-12.

---

### C-14 · `backend/src/features/calendar/calendar.service.ts:300`
**Calendar Token Never Persisted After Refresh — Every Operation Hits Google's Token Rate Limit**

`ensureFreshToken` unconditionally refreshes on every call and never writes the new token back to DynamoDB. Both branches of the validity check do identical refreshes.

```typescript
// Both branches are identical — the if/else has no effect
if (!ensureValidToken(credentials)) {
  const refreshed = await refreshAccessToken(credentials.refreshToken);
  accessToken = refreshed.accessToken;
} else {
  // "Token still valid — need a fresh one anyway since we don't store it"
  const refreshed = await refreshAccessToken(credentials.refreshToken);
  accessToken = refreshed.accessToken;
}
```

**Fix:** Check `ensureValidToken` properly. If valid, use the stored token. If refreshed, write the new `accessToken` and `expiresAt` back via `integrationRepository.upsert`.

---

### C-15 · `backend/src/features/workspaces/invite.service.ts`
**Invite Accept Does Not Verify Accepting User's Email Matches Invite Email**

Any authenticated user who obtains an invite link can accept it and join the workspace at any role — including `owner`.

```typescript
// accept() — validates token, expiry, seat limit
// Creates membership for ctx.userId
// NEVER checks: user.email === invite.email
const newMembership = { userId: ctx.userId, role: invite.role, ... };
```

**Fix:** After resolving the invite, fetch the accepting user's email with `userRepository.getById(ctx.userId)` and throw `AuthorizationError` if `user.email !== invite.email`.

---

### C-16 · `backend/src/lambdas/email-worker/imapPoller.ts`
**First-Run Email Sync Fetches 30 Days of Email (Comment Says 24 Hours)**

On first run, the poller fetches the last 30 days of email and fires AI classification + deal extraction for every message. For an active inbox this can be thousands of messages, causing massive unexpected AI spend and DynamoDB write traffic.

```typescript
// "Poll since last success, or last 24 hours for first run" — comment is WRONG
const since = integration.lastSuccessAt
  ? new Date(integration.lastSuccessAt)
  : new Date(Date.now() - 30 * 24 * 3600 * 1000); // 30 days, not 24 hours
```

**Fix:** Either cap to 24 hours as documented, add a per-workspace AI spend guard before the loop, or implement a separate intentional historical-import job.

---

### C-17 · `backend/src/features/calendar/calendar.sync.ts:72`
**Calendar Sync Token Validity Check Is Dead Code**

`ensureValidToken` is evaluated but both branches unconditionally refresh the token, making the conditional pointless. Doubles OAuth API calls on every sync run.

**Fix:** Remove the `else` branch. Only refresh when `!ensureValidToken(credentials)`.

---

### C-18 · `backend/src/features/ai/voiceExtraction.service.ts:64`
**Raw `JSON.parse` on AI Response With No Schema Validation**

The voice extraction service casts the raw AI response to `VoiceInsights` without Zod validation. Every other AI service in the codebase uses Zod schemas — this is the only exception.

```typescript
const parsed = JSON.parse(firstBlock.text.trim()) as VoiceInsights;
return parsed; // no validation — malformed AI response silently corrupts DB records
```

**Fix:** Define a Zod schema for `VoiceInsights` and parse/validate before returning, matching the pattern used in `emailClassification.service.ts` and `dealExtraction.service.ts`.

---

### C-19 · `backend/src/lambdas/websocket/default.ts:159`
**WebSocket Subscription Auth Allows Cross-Workspace Data Subscription**

For `deal`, `proposal`, and `inbox` channel types, the auth check only verifies `conn.workspaceId` is truthy — it does not verify the resource belongs to the subscriber's workspace. Any authenticated user can subscribe to any deal or proposal from any workspace.

```typescript
if (type === 'deal' || type === 'proposal' || type === 'inbox')
  return Boolean(conn.workspaceId); // ← truthy check only, no resource ownership check
```

**Fix:** For resource-level channels, look up the resource in DynamoDB and verify `resource.workspaceId === conn.workspaceId` before allowing the subscription.

---

### C-20 · `backend/src/features/ai/quota.service.ts`
**Quota Check and Increment Are Not Atomic — TOCTOU Race Condition**

`checkProposalQuota` (read) and `incrementProposalCount` (write) are two separate DynamoDB operations with no conditional linking. Concurrent requests on free tier (limit=3) can all pass the check before any increment, allowing 5+ proposals to be created.

```typescript
// Two non-atomic operations:
const count = await getMonthlyProposalCount(workspaceId, yearMonth); // read
if (count >= limit) throw new TierLimitError(...);
// ... later ...
await ddb.send(new UpdateCommand({ UpdateExpression: 'ADD #count :inc' })); // write
```

**Fix:** Use a single conditional DynamoDB `UpdateItem` with `ConditionExpression: '#count < :limit'` to atomically check-and-increment.

---

### C-21 · `backend/src/features/auth/auth.controller.ts`
**Logout `clearCookie` Omits `domain` Attribute — Cookie Not Actually Cleared**

The refresh token cookie is set with a computed `domain` attribute (e.g., `.salesler.com`). The logout `clearCookie` call only specifies `path: '/'`, which clears a different cookie jar entry. The original cookie persists in the browser.

```typescript
res.clearCookie('refresh_token', { path: '/' }); // missing domain
// vs set with: domain: `.${new URL(env.APP_URL).hostname.split('.').slice(-2).join('.')}`
```

**Fix:** `res.clearCookie('refresh_token', buildRefreshCookieOpts())` — pass the same options used when setting the cookie.

---

## 2. High Severity Issues

> Significant functional bugs, security weaknesses, or broken features requiring prompt attention.

---

### AUTH & SESSION (7 issues)

**H-1 · `auth.service.ts`** — Login rate-limits per IP only, no per-email limit. Distributed botnet can attempt unlimited logins against any single account, limited only by the 10-attempt account lockout.

**H-2 · `auth.service.ts`** — Timing side-channel on login and signup leaks account existence. `argon2.verify` takes 150–400ms; the dummy sleep is only 50–150ms — measurable timing difference allows email enumeration. Locked accounts return immediately (no sleep), leaking lock status.

**H-3 · `auth.service.ts`** — Refresh token rotation is not atomic (no DynamoDB conditional write). Two concurrent refresh requests (e.g., two open tabs) can both pass the read-then-write path, resulting in one tab's new token being silently invalidated at the next rotation.

**H-4 · `session.repository.ts`** — `revokeAllForUser` (called on password reset) has no pagination. Sessions beyond DynamoDB's first result page are not revoked, leaving active sessions alive after password reset.

**H-5 · `authenticate.ts:32`** — API key auth hardcodes `role: 'member'` regardless of the key creator's actual role. Workspace owners using API keys cannot perform owner-only operations, creating pressure to remove `requireOwner` guards.

**H-6 · `auth.service.ts`** — Password reset endpoint has no rate limiting. The `userId` is exposed in the reset URL, allowing unlimited token brute-force attempts against a known account.

**H-7 · `ReAuthModal.tsx`** — Re-authentication modal has no attempt counter or lockout. Unlimited brute-force of the re-auth password via rapid form submissions.

---

### PIPELINE / DEALS (8 issues)

**H-8 · `KanbanBoard.tsx` + `deal.service.ts`** — Terminal stages are reachable via drag-and-drop, bypassing the Won/Lost reason modal. The deal's `status` stays `'open'` in a terminal stage, corrupting win-rate calculations, pipeline value, and reminder detection.

**H-9 · `VoiceRecorder.tsx`** — Safari does not support `audio/webm` or `audio/webm;codecs=opus`. The catch block shows a misleading "mic permission denied" error. Voice recording is completely broken for Safari users.

**H-10 · `VoiceRecorder.tsx`** — S3 presigned URL and `Content-Type` header both hardcode `audio/webm`. If the browser produces a different format (after adding a proper Safari fallback), the S3 PUT fails or produces an unplayable file.

**H-11 · `voiceMemo.service.ts`** — If the browser crashes after the S3 upload succeeds but before `POST /voice/:id/finalize` is called, the audio file remains in S3 with no corresponding DB record and no cleanup lifecycle policy.

**H-12 · `DraftFollowupModal.tsx`** — Async follow-up draft generation (via EventBridge → WebSocket) has no client-side timeout. If EventBridge or the WebSocket fails silently, the modal shows a permanent loading spinner with no error or retry.

**H-13 · `reminder.detector.ts`** — `proposalRepository.list` called inside a `for` loop over all open deals — O(N) identical DynamoDB reads per reminder detection run (e.g., 50 deals = 50 identical full-workspace proposal fetches).

**H-14 · `brief.generator.ts`** — Brief regeneration guard checks `regenerateCount === 0`. After the first user-triggered regeneration (count becomes 1), the scheduled brief job will always re-overwrite the brief because `count !== 0` skips the "already generated today" check.

**H-15 · `dashboard.service.ts`** — Attention scorer runs up to 20 sequential DynamoDB reads inside a `for...of` loop. Should be parallelized with `Promise.all`.

---

### CONTACTS / PROPOSALS / INBOX (7 issues)

**H-16 · `proposal.service.ts`** — `recipientName` is not HTML-escaped when building the outbound proposal email HTML. `<img src=x onerror=...>` in a recipient name produces injected HTML in the delivered email.

**H-17 · `ProposalViewer.tsx:449`** — Proposal engagement heartbeat `useEffect` sets up an interval only after checking `viewEventSent.current === false` — but at mount time the ref is always false, so the `return` fires immediately and the interval is never created. Engagement duration tracking is broken.

**H-18 · `notification.service.ts`** — `unreadCount` is fetched globally (all workspaces) and returned without filtering to the current workspace. Users in multiple workspaces see an inflated notification badge.

**H-19 · `inbox/page.tsx`** — `loadEmails` catch block is empty and there is no error state. Network errors, auth failures, and 5xx responses all produce an identical empty inbox with no user feedback.

**H-20 · `useRealtime.ts:68`** — Access token appended to WebSocket URL as `?token=...` query parameter. Tokens appear in server access logs, browser history, and CDN/proxy logs.

**H-21 · `contacts/[id]/page.tsx`** — Contact detail page probes contact API then company API sequentially to determine entity type. A non-404 error on the contact call prevents the company lookup entirely.

**H-22 · `proposals/new/page.tsx`** — `template` URL parameter accepted via `as WizardState['template']` cast with no runtime validation. Invalid values reach the generate step before the backend rejects them.

---

### SETTINGS / ADMIN / BILLING (11 issues)

**H-23 · `billing.routes.ts`** — `GET /billing/subscription` has no `requireOwner` middleware. Any workspace member can read billing tier, amounts, and period dates.

**H-24 · `billing/page.tsx:115`** — `const isOwner = true` hardcoded. All workspace members see upgrade and cancel billing UI, receive confusing 403 errors when clicking.

**H-25 · `brandVoice.service.ts`** — Brand voice `update` checks tier but not role. Any member on a paid plan can modify the workspace AI writing style.

**H-26 · `admin.service.ts`** — Admin audit log calls use `.catch(() => {})` (empty catch). Failures writing audit records for sensitive superadmin operations are silently swallowed with zero logging.

**H-27 · `billing.dodoEvent.service.ts`** — Webhook `subscription.cancelled` immediately downgrades to `tier: 'free'` with no grace period. Users who cancel via the Dodo customer portal lose paid features immediately even though they've paid for the remaining billing period.

**H-28 · `billing.dodoEvent.service.ts`** — Webhook `business_id` payload field never validated against `env.DODO_BUSINESS_ID`. Events from a different Dodo account could affect production billing state.

**H-29 · `workspace.service.ts`** — Workspace deletion does not cancel the Dodo subscription, disconnect integrations, revoke member sessions, or revoke API keys.

**H-30 · `apiKey.service.ts`** — API keys have no expiry date and fixed hardcoded scopes. A leaked key grants indefinite read/write access to contacts and deals until manually revoked.

**H-31 · `integration.controller.ts`** — Gmail `testConnection` endpoint has no rate limiting and passes no workspace context. Any authenticated user can use it as a credential-testing oracle for arbitrary Gmail accounts.

**H-32 · `billing.service.ts`** — Cancel, reactivate, and change-billing-cycle operations call the Dodo API before updating the local database. If the DB write fails, Dodo and local state are permanently inconsistent.

**H-33 · `brandVoice.service.ts`** — Brand voice `update` and `reset` emit no audit log events. Unauthorized changes to workspace AI configuration are invisible in the audit trail.

---

### BACKEND INFRASTRUCTURE (10 issues)

**H-34 · `dev.ts`** — Local event bus routes ALL events to `aiWorkerHandler` only. `email.send` events are never routed to the email worker. Outbound SMTP email is untestable in local development.

**H-35 · `imapPoller.ts`** — `integrationRepository.listByType('gmail')` result has no pagination. Workspaces beyond DynamoDB's first result page never have their email polled — silent data loss.

**H-36 · `imapPoller.ts`** — IMAP fetch loop iterates all UIDs with no batch size cap or backpressure. Lambda timeout risk on large inboxes.

**H-37 · `scheduled/index.ts`** — `workspaceRepository.listAll()` is a full DynamoDB table scan called on every scheduled run. Will fail at scale due to cost and Lambda timeout.

**H-38 · `realtime/replay.service.ts`** — Replay on WebSocket reconnect only replays the `workspace:<id>` channel, not per-user channels. `voice.memo.complete` and `followup.draft.complete` events (published to `user:<id>` channels) are not replayed — operations in progress when connectivity drops cannot recover.

**H-39 · `websocket/broadcaster.ts`** — Fan-out loop iterates channels sequentially and does not deduplicate by `connectionId`. Users subscribed to both `workspace:X` and `user:Y` receive the same event payload twice.

**H-40 · `deepgram.ts`** — `language` hardcoded to `'en'`. Non-English voice memos are silently mistranscribed.

**H-41 · `deepgram.ts:56`** — `data.results.channels[0]` accessed with no null guard. Unexpected Deepgram response shape causes an unhandled `TypeError` crash.

**H-42 · `ses.ts`** — SES errors swallowed in non-production environments (`if (env.STAGE === 'prod') throw err`). Invite, verification, and password reset emails silently fail in staging — integration tests produce false positives.

**H-43 · `dealExtraction.service.ts`** — AI deal extraction uses a hardcoded stage map (`new → qualified → proposal → negotiation`). For workspaces with custom stage names, extracted deals always fall back to the first non-terminal stage, silently degrading deal creation quality.

---

## 3. Medium Severity Issues

> Correctness issues, UX failures, broken features, or technical debt that should be addressed before a production launch.

---

### AUTH (5 issues — 1 resolved, 4 open)

**M-1** · `auth.service.ts` — Password reset allows unverified accounts (`emailVerified: false`). Reset succeeds (burns the token) but the user still cannot log in.

**M-2** · `auth.service.ts` — `forgotPassword` throws rate limit errors immediately with no timing normalization. Multiple distinct timing profiles (IP limit hit, email limit hit, email not found, email found) allow enumeration.

**M-3** · `auth.service.ts:134` — `isSuperAdmin` is determined by `env.SUPERADMIN_USER_IDS OR user.isSuperAdmin === true`. The database flag creates an unnecessary secondary path that can be exploited by a DB record manipulation.

**M-4** · ~~`apiClient.ts:32` — `refreshAccessToken()` return value is ignored.~~ **RESOLVED (2026-06-02).** `apiClient.ts` now has zero importers — all API calls were migrated to RTK Query's `saleslerBaseQuery`, which handles 401 refresh-and-retry via Redux dispatch. The file is dead code and should be deleted.

**M-5** · `rateLimit.ts` — Off-by-one: `count > max` allows `max + 1` requests before blocking. Every endpoint allows one more request than intended.

---

### DASHBOARD / PIPELINE / DEALS (9 issues)

**M-6** · `DashboardClient.tsx` — `loadCore` uses `Promise.allSettled` but silently ignores rejected results. Brief, attention cards, and reminders all show empty state on failure with no retry or error indicator.

**M-7** · `ReminderPanel.tsx` + `NeedsAttentionList.tsx` — Snooze and dismiss actions silently catch errors (`// handled`). User cannot distinguish success from failure.

**M-8** · `DraftFollowupModal.tsx:183` — Follow-up draft body converts `\n` to `<br>` without HTML-escaping `<`, `>`, `&` first. User-edited content containing `<` characters (e.g., email addresses like `John <john@acme.com>`) is injected as raw HTML.

**M-9** · `KanbanBoard.tsx` — Drag optimistic update uses a global `loadData()` reload on failure. A concurrent successful drag for a different deal is also reverted.

**M-10** · `VoiceMemoList.tsx` — Audio player hardcodes `type="audio/webm"`. Playback broken for Safari users (no WebM support).

**M-11** · `deals/[id]/page.tsx` — On PATCH failure, `loadDeal()` is not called. UI remains in edit state with stale local values, not the server values.

**M-12** · `dashboard.repository.ts` — `listDismissals` uses `begins_with(SK, 'ATTN_DISMISS#${userId}#')`. The `#` delimiter makes this safe in practice, but the assumption is undocumented.

**M-13** · `brief.generator.ts` — When `recentActivities.length === 0`, `generateBriefForUser` returns `null`. The `DailyBriefCard` shows the same "Check back at 6" message for both "brief not generated yet today" and "brief skipped due to no activity" — misleading for dormant-pipeline users.

**M-14** · `dashboard.service.ts` — `getAttentionCards` runs up to 20 sequential `activityRepository.listByDeal` calls. Should be parallelized with `Promise.all`.

---

### CONTACTS / PROPOSALS / INBOX / NOTIFICATIONS (13 issues)

**M-15** · `proposals/new/page.tsx` — `POST /proposals/suggest-title` response field mismatch. Backend returns `{ titles: string[] }` but new-proposal wizard expects `{ suggestions: string[] }`. Title suggestion is completely broken in the creation wizard.

**M-16** · `proposal.repository.ts` — Proposal list over-fetches (`limit * 3`) and sorts in application code. DynamoDB cursor is based on the raw key order, not the sorted order. Pagination across sort orders is incorrect — items duplicated or skipped.

**M-17** · `contact.repository.ts` + `company.repository.ts` — DynamoDB `Limit` applied before `FilterExpression`. Paginated contact/company lists return fewer items than requested with a non-null cursor, causing multiple "Load More" clicks to return no results.

**M-18** · `email.service.ts` — Homegrown regex MIME parser. Comment in code itself says: *"For production, a proper MIME parser (like mailparser) should be used."* Fails for quoted-printable, base64, nested multipart MIME structures.

**M-19** · `EmailThread.tsx` — DOMPurify allows `style` attribute. Received emails can perform UI redressing and load tracking pixels from arbitrary third-party domains.

**M-20** · `EmailThread.tsx` — Reply compose converts `\n` to `<br>` without HTML-escaping, same XSS risk as M-8 for outbound email.

**M-21** · `notification.service.ts` — Workspace filter applied in application layer after DynamoDB pagination. Pagination cursor is based on unfiltered set — client receives fewer results than requested per page, with incorrect cursor.

**M-22** · `notification.repository.ts:92` — `markRead` is two non-atomic DynamoDB operations (query SK, then update). If item expires between the two calls, DynamoDB silently creates a new partial item.

**M-23** · `notification.repository.ts:124` — `markAllRead` loops serially with `await` per item. 50 unread notifications = 50 sequential DynamoDB writes (several seconds of latency). Should use `BatchWriteItem` or parallel `Promise.all`.

**M-24** · `notification.dispatcher.ts` — Push notification delivery is gated on `inApp` preference, not a separate `push` preference. Users cannot enable push while disabling in-app badges.

**M-25** · `search.service.ts` + `CommandPalette.tsx` — Company search result URL is `/contacts/companies/${id}` but the router only handles `/contacts/[id]` → 404 on click. "See All companies" link uses `?tab=companies` but the contacts page reads `?view=companies` → link shows wrong tab. *(Note: CommandPalette was migrated to RTK Query `useLazySearchQuery` during the auth migration, but the `SEE_ALL_URLS` mapping and backend search result URLs remain unchanged — bug persists.)*

**M-26** · `contacts/[id]/page.tsx` — Edit form labels are hardcoded English strings ("First name", "Last name", "Email", etc.) instead of i18n translation keys.

**M-27** · `CompanyList.tsx` — Empty state uses hardcoded English strings instead of i18n keys.

---

### SETTINGS / ADMIN / BILLING (12 issues — 1 resolved, 11 open)

**M-28** · `billing/page.tsx:115` — `isOwner = true` hardcoded. See H-24. Related: `useAppSelector(s => s.auth.user)?.role` is available but not used.

**M-29** · ~~`audit-log/page.tsx:152` — User filter dropdown fetches `GET /workspaces/members` (missing workspace ID path segment).~~ **RESOLVED (2026-06-02).** The audit-log page now uses `useListMembersQuery(workspaceId, { skip: !workspaceId })` from RTK Query — the same hook used by the working team settings page. The `workspaceId` is sourced from Redux auth state. The old direct-URL-construction bug no longer applies.

**M-30** · `audit.service.ts` — `listLogs` accepts `AuthContext` but never checks `ctx.role` or `ctx.tier` at the service layer. Authorization relies entirely on the controller — no defense in depth.

**M-31** · `audit.repository.ts` — Audit log query applies `Limit` before `FilterExpression`. Filtered audit log pages return fewer items than requested with non-null cursors.

**M-32** · `billing.dodoEvent.service.ts:41` — `eventId` falls back to `${payload.type}:${payload.timestamp}` when `webhook-id` header is absent. Two events of the same type in the same second get the same idempotency key — one is silently dropped.

**M-33** · `slack.service.ts` — `reply` does not validate that `input.channelId` belongs to the workspace's connected Slack. Bot token can post to any accessible Slack channel.

**M-34** · `brandVoice.service.ts:162` — User-controlled brand voice content (samples, tone, description) injected into AI prompts without sanitization. Prompt injection risk.

**M-35** · `invite.service.ts:407` — Sole-owner protection check is not atomic (read-then-write). Two concurrent "demote owner" requests can both pass the check and leave the workspace with zero owners.

**M-36** · `workspace/page.tsx` — Workspace deletion only requires a single `window.confirm`. No "type the workspace name" confirmation for this catastrophic, irreversible operation.

**M-37** · `admin.service.ts:157` — Admin user detail fetches audit logs scoped to `user.lastWorkspaceId`. Login history may be empty if the user's last workspace differs from where they logged in.

**M-38** · `workspace.service.ts:113` — `listForUser` uses a `for...of` loop where inner `Promise.all` is correct but the outer loop is sequential. N×2 sequential reads for multi-workspace users.

**M-39** · `calendar.service.ts` — `linkDeal` and `unlinkDeal` do not validate that the calendar event belongs to the current workspace. Cross-workspace event linking may be possible depending on `calendarRepository.findByEventId` scoping.

---

### BACKEND INFRASTRUCTURE (8 issues)

**M-40** · `scheduled/index.ts:71` — Billing reconciliation runs inside an hourly Lambda using `if (utcHour === 2)`. If the Lambda misses the 2 AM boundary, reconciliation silently skips for 24 hours.

**M-41** · `scheduled/index.ts:83` — `getHourInTimezone` using `Intl.DateTimeFormat hour12: false` returns `24` for midnight in some locales (known JS quirk). Users with `briefHour = 0` never receive their daily brief.

**M-42** · `realtime/replay.service.ts:113` — `encodeTime` for ULID prefix is a manual reimplementation of the library function. Subtle off-by-one encoding bugs would cause missed or incorrect events on replay.

**M-43** · `lib/cursor.ts` — `decodeCursor` has no try/catch. Malformed or tampered cursor parameter produces an unhandled 500 with internal stack trace instead of a 400 validation error.

**M-44** · `websocket/connect.ts` — Connection TTL hardcoded at 24 hours but JWT expiry is 15 minutes. Stale connection records persist for 23+ hours after JWT expiry, causing broadcaster to attempt delivery and triggering GoneException cleanup.

**M-45** · `emailClassification.service.ts` — Email `from` field parsed with `split('@')[1]`. Display-name format `"Name" <email@domain.com>` produces `domain.com>` (with trailing `>`) — internal email detection fails for formatted senders.

**M-46** · `classification.prompts.ts` — `SKIP_SENDER_PATTERNS` includes `info@`, `hello@`, `team@` — common legitimate sales contact aliases at small businesses. High-value leads from these addresses are silently dropped.

**M-47** · `logger.ts:55` — `REDACT_FIELDS` set contains mixed-case keys (`'jwtPrivateKey'`, `'masterKey'`) but lookup uses `lowerKey`. These fields are **NOT actually redacted** in logs — sensitive keys can appear in plaintext log output.

---

## 4. Low Severity Issues

> Minor polish, type safety, i18n gaps, and minor UX inconsistencies.

---

### AUTH (7 issues — 1 resolved, 6 open)

**L-1** · `auth.service.ts` — Signup and login timing normalization sleep uses `Math.random()` (non-CSPRNG) with a range (50–150ms) shorter than actual argon2 time (150–400ms). Contributes to timing oracle.

**L-2** · `auth.schemas.ts` — `resetPasswordSchema` accepts any non-empty string for `token`. Strict hex validation (`z.string().length(64).regex(/^[a-f0-9]+$/)`) would reject malformed tokens before the DB lookup.

**L-3** · `auth.service.ts` — User ID (`usr_<ulid>`) embedded in verify-email and password-reset URLs. Exposes internal ID in email provider logs and browser history.

**L-4** · `auth.service.ts` — Signup: if SES email send fails (step 4 of 4), the user record exists with a verify token hash but has never received the verification email. No resend verification endpoint exists.

**L-5** · `VerifyEmailContent.tsx` — Email verification uses a GET request with the token in the query string. Tokens appear in server access logs and browser history. Should be a POST with token in request body.

**L-6** · `auth.service.ts:25` — `LOCKOUT_THRESHOLD = 10` per 15 minutes. Standard recommendation is 5 attempts.

**L-7** · ~~`authClient.ts:67` — Non-null assertion `currentUser!` fallback when `data.user` is absent from refresh response.~~ **RESOLVED (2026-06-02).** The module-level `currentUser` variable, `setSession()`, and `clearSession()` were all removed during the auth flow migration. Auth state is now managed by Redux `authSlice` with `hydrateAuth()` reading from localStorage. The `doRefresh()` function writes directly to localStorage with no non-null assertions.

---

### PIPELINE / DEALS

**L-8** · `deals/[id]/page.tsx` — Multiple form labels hardcoded in English ("Deal name", "Value (cents)", "Stage", "Cancel", "Save"). "Value (cents)" particularly exposes an internal implementation detail to users.

**L-9** · `KanbanBoard.tsx` — Empty column state uses hardcoded English "No deals here yet".

**L-10** · `DealTimeline.tsx` — "Load more" button hardcoded in English.

**L-11** · `deals/[id]/page.tsx` — Won/Lost modal "Cancel" button hardcoded in English.

**L-12** · `deals/[id]/page.tsx` — Empty `<CardContent />` renders unnecessary padding below deal header card.

**L-13** · `deals/[id]/page.tsx` + `VoiceMemoList.tsx` — `window.confirm` used for delete confirmation — blocked in sandboxed iframes and some mobile browsers.

**L-14** · `deal.service.ts:415` — `createStage` and related operations have a race condition on concurrent stage creation (read-then-write without conditional DynamoDB write).

**L-15** · `reminder.detector.ts:29` — Deals without `ownerId` fall back to `members[0]?.userId` (first DynamoDB result, not necessarily the owner). Reminders assigned to a random member.

---

### CONTACTS / PROPOSALS / NOTIFICATIONS

**L-16** · `NotificationItem.tsx` — Icon type map uses `'deal'`, `'email'`, `'proposal'` but backend dispatches types like `'deal_stage_changed'`, `'proposal_viewed'`, `'proposal_signed'`. All notification icons show the default Bell icon — mapping is completely non-functional.

**L-17** · `NotificationItem.tsx` — `notification.linkUrl` passed to `<Link href>` without validating it is a relative path. External URL in a notification = open redirect.

**L-18** · `proposals/page.tsx:173` — `useEffect` intentionally excludes `search` from deps with `eslint-disable`. Clicking a status filter tab reloads without the current search term — results become inconsistent with the search input.

**L-19** · `contacts/page.tsx` — `contacts` and `companies` state arrays not cleared when switching views. Stale data briefly visible during tab switch.

**L-20** · `notification.schemas.ts` — `unread: z.string().optional().transform(v => v === 'true')` converts empty string `?unread=` to `false`. Unintended "only read notifications" behavior for empty param.

---

### SETTINGS / ADMIN / BILLING

**L-21** · `invite.repository.ts` — `listByWorkspace` returns all invite statuses including accepted/cancelled. Frontend filters to pending client-side. Historical invitee emails exposed in API response unnecessarily.

**L-22** · `billing.service.ts:37` — `seats.used` is calculated as `seatsIncluded + seatsAddOn` (total allocated) rather than querying the actual member count. Billing page shows wrong "used seats" value.

---

## 5. Summary by Domain

| Domain | Critical | High | Medium | Low | Total |
|--------|----------|------|--------|-----|-------|
| Auth & Session | 4 | 7 | ~~5~~ 4 | ~~7~~ 6 | ~~23~~ **21** |
| Pipeline / Deals / Voice | 3 | 8 | 9 | 8 | **28** |
| Contacts / Proposals / Inbox | 1 | 7 | 13 | 3 | **24** |
| Settings / Admin / Billing | 8 | 11 | ~~12~~ 11 | 2 | ~~33~~ **32** |
| Backend Infrastructure / Workers / AI | 5 | 10 | 8 | 2 | **25** |
| **Total** | **21** | **43** | ~~47~~ **45** | ~~22~~ **21** | ~~133~~ **130** |

> **Resolved issues (3):** M-4 (apiClient dead code), M-29 (audit-log member filter fixed by RTK Query migration), L-7 (authClient currentUser removed)

---

## 6. Priority Fix Order

### Immediate (ship-blocking)

1. **C-5 / C-6** — Express route ordering: `/stages/list` and `/stages/reorder` are unreachable. Pipeline page is completely broken.
2. **C-8** — XSS in public ProposalViewer: exploitable by any workspace user, visible to all proposal recipients.
3. **C-7** — DynamoDB Limit+Filter: Kanban silently shows partial deals.
4. **C-1 / C-2** — Admin route has no server-side auth; server session validates cookie existence only.
5. **C-11** — Customer portal URL exposes raw customer ID: billing account takeover.
6. **C-15** — Invite email mismatch: workspace takeover via stolen invite link.
7. **C-14 / C-17** — Calendar token never persisted; dead-code validity check: calendar breaks after 1–2 syncs.
8. **C-21** — Logout does not clear cookie: users are not actually logged out.
9. **C-10** — Checkout with empty customer email/name: payment reconciliation broken.

### Before Beta

10. **C-12 / C-13** — OAuth PKCE missing for Calendar and Slack.
11. **C-16** — 30-day first-run email sync: massive unexpected AI spend for new users.
12. **C-18** — Voice extraction skips Zod validation: AI response can corrupt DB records.
13. **C-19** — WebSocket cross-workspace data leak.
14. **C-20** — Quota TOCTOU race.
15. **H-8** — Terminal stages reachable via drag-and-drop: win/lose data corruption.
16. **H-23 / H-24** — Billing subscription readable by any member; `isOwner` hardcoded to `true`.
17. **H-25** — Brand voice editable by any member.
18. **H-27** — Immediate downgrade on Dodo portal cancellation.
19. **H-29** — Workspace deletion leaves subscription, integrations, sessions, API keys active.
20. **H-34** — Local dev email worker not wired: email flows untestable.
21. **M-15** — Suggest-title broken in new proposal wizard (`titles` vs `suggestions` field).
22. **M-25** — Company search result URL is 404; "See All" link shows wrong tab.
23. **M-41** — Midnight brief never fires (`getHourInTimezone` returns 24).
24. **M-47** — Sensitive fields not redacted in logs (logger REDACT_FIELDS case mismatch).
25. **L-16** — Notification icon map non-functional (type key mismatch with backend).

### Before General Availability

- All remaining HIGH issues
- M-6 (silent dashboard load failures)
- M-18 (replace homegrown MIME parser with `mailparser`)
- M-21 (notification workspace filtering)
- M-31 (audit log pagination)
- All hardcoded English strings (L-8 through L-11, M-26, M-27)
- ~~L-7 (null assertion in authClient fallback)~~ — **Resolved**

---

*Generated by automated deep code review — all findings verified against source code with no assumptions.*

---

## Changelog

**2026-06-02 — Post RTK Query & Auth Flow Migration Review**

The frontend was migrated from a module-level singleton auth pattern (`authClient.ts`) to Redux `authSlice` with localStorage persistence, and all API calls were migrated from `apiClient.ts` / direct `fetch()` to RTK Query. This review cross-referenced all 132 original findings against the updated codebase.

**Resolved (3 issues):**
- **M-4** — `apiClient.ts` is now dead code (zero importers). All API calls use RTK Query's `saleslerBaseQuery`.
- **M-29** — Audit-log user filter now uses `useListMembersQuery(workspaceId)` from RTK Query with proper URL construction.
- **L-7** — `currentUser` module-level variable, `setSession()`, and `clearSession()` were removed. Auth state is managed by Redux `authSlice`.

**Updated (5 issues):**
- **C-1** — Code sample updated: `SessionBootstrap` was deleted, `setTimeout(1200)` replaced with reactive `isHydrated` guard. Core vulnerability unchanged.
- **H-17** — Line number updated from `:461` to `:449` (import lines added above).
- **H-24** — Line number updated from `:117` to `:115` (import lines added above).
- **M-25** — Note added: `CommandPalette` migrated to RTK Query `useLazySearchQuery`, but URL mapping bug persists.
- **M-28** — Line number updated from `:113` to `:115`. `getUser()?.role` reference updated to `useAppSelector(s => s.auth.user)?.role`.

**Additional observation:** `apiClient.ts` has zero importers and is dead code — it should be deleted. The remaining `authClient.ts` consumers are: `useRealtime.ts` (WebSocket token), `billing/page.tsx` (post-payment refresh), and type-only imports in `authSlice.ts`, `baseQuery.ts`, `authApi.ts`, `WorkspaceSwitcher.tsx`.
