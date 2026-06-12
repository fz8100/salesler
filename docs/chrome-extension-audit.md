# Chrome Extension Compliance Audit Report

**Audit Date:** 2026-06-10
**Spec Reference:** `plan/features/12-chrome-extension.md`
**Scope:** Full end-to-end comparison of the Chrome Extension spec against the current implementation across `chrome-extension/`, `backend/`, and `frontend/` codebases
**Total Findings:** 52

---

## Executive Summary

The Chrome Extension implementation **fundamentally diverges from the spec**. The spec describes a **DM capture tool** for Twitter (X) and LinkedIn messaging that passively reads conversations via DOM scraping and pushes them to a backend ingestion pipeline. The actual implementation is a **LinkedIn profile scraper + Gmail email scraper** that saves contacts/deals via existing REST API endpoints using API key authentication.

The implementation is functional for its current scope (one-click contact/deal creation from LinkedIn profiles and Gmail), but almost none of the spec's core requirements are met. There are zero backend extension-specific endpoints, zero DM conversation handling, zero Twitter support, and zero conversation sync infrastructure.

---

## Architecture Comparison

### Spec Architecture

```
Content Scripts (x.com/messages, linkedin.com/messaging)
  → DOM scraping of DM conversations
  → Background service worker batches & sends
  → POST /api/extension/ingest
  → Backend classifies via AI, creates deals/contacts/activities
  → DM activities visible in inbox with badges
```

### Actual Architecture

```
Content Scripts (linkedin.com/*, mail.google.com/*)
  → DOM scraping of LinkedIn profiles + Gmail email headers
  → Popup requests page data on-demand via GET_PAGE_DATA message
  → User clicks "Save as Contact" or "Save as Deal"
  → POST /contacts or POST /deals via API key auth
  → Standard contact/deal created with source hardcoded to 'manual'
```

---

## Finding Categories

| Priority | Count | Description |
|----------|-------|-------------|
| P0 | 5 | Core spec features entirely missing |
| P1 | 16 | Significant spec requirements not implemented |
| P2 | 17 | Spec deviations, missing fields, partial implementations |
| P3 | 14 | Polish items, edge cases, compliance gaps |

---

## P0 — Core Spec Features Entirely Missing

### EXT-01 — No Twitter/X DM capture (P0)

**Spec requirement:** Content script `twitter-dms.js` runs on `x.com/messages`, parses conversation list, detects new messages within 30s, captures sender handle/display name/timestamp/attachment URLs.

**Actual state:** No Twitter content script exists. The manifest has no `x.com` host permissions. No file `twitter.ts`, `twitter-dms.ts`, or `x.ts` exists anywhere in the extension source. The only content scripts are `linkedin.ts` (profile scraping) and `gmail.ts` (email header scraping).

**Files checked:**
- `chrome-extension/manifest.json` — host_permissions only include `linkedin.com` and `mail.google.com`
- `chrome-extension/src/content/` — only `linkedin.ts` and `gmail.ts`

**Impact:** The primary differentiator described in the spec — "no CRM captures X DMs natively" — is completely absent.

---

### EXT-02 — No LinkedIn DM capture (P0)

**Spec requirement:** Content script `linkedin-dms.js` runs on `linkedin.com/messaging`, parses conversation panel, extracts participant + message data, sends to backend. Captures company affiliation and role.

**Actual state:** The LinkedIn content script at `chrome-extension/src/content/linkedin.ts` scrapes **profile pages** (lines 22-24: `isProfilePage()` checks `/in/[^/]+/` URL pattern), not messaging pages. It extracts name, headline, company, location, and profile URL from the profile DOM. No messaging DOM parsing exists. No conversation list handling. No message detection.

**Files checked:**
- `chrome-extension/src/content/linkedin.ts:22-24` — `isProfilePage()` checks for `/in/` profile URLs only
- `chrome-extension/src/content/linkedin.ts:49-84` — `scrapeProfile()` extracts profile card data, not messages

**Impact:** LinkedIn DM capture, the second core feature of the spec, is entirely missing. The extension captures LinkedIn profiles instead.

---

### EXT-03 — No backend ingestion endpoint (P0)

**Spec requirement:** `POST /api/extension/ingest` receives messages with payload `{ source, conversationId, participant, message, thread }` and returns `{ activityId, dealId?, contactId? }`. Messages are classified via AI (same as email classification), create deals/contacts, and push to inbox.

**Actual state:** No `/extension` route exists in the backend. The file `backend/src/lambdas/api/app.ts` (lines 54-76) mounts 23 route groups — none for `/extension`. No `extension.routes.ts` file exists. No feature directory `backend/src/features/extension/` exists. The extension calls `POST /contacts` and `POST /deals` (general-purpose endpoints) instead.

**Files checked:**
- `backend/src/lambdas/api/app.ts:54-76` — all 23 mounted routes, none is `/extension`
- `backend/src/lambdas/api/routes/` — 23 route files, none for extension
- `backend/src/features/` — 20 feature modules, none for extension

**Impact:** No AI classification of DM content, no automatic deal/contact creation pipeline, no activity tracking for DM messages.

---

### EXT-04 — No DM conversation data model (P0)

**Spec requirement:** `DmConversation` entity with PK `WORKSPACE#[id]`, SK `DM_CONV#[source]#[conversationId]`. Attributes: source, conversationId, participantHandle, participantName, isSynced, lastMessageAt, dealId, contactId. Activities stored with type `twitter_dm_received` / `linkedin_dm_received`.

**Actual state:** No DmConversation entity exists anywhere in the codebase. No `DM_CONV` key pattern. No `isSynced` field. No `conversationId` tracking. No `twitter_dm_received` or `linkedin_dm_received` activity types.

**Files checked:**
- `backend/src/features/deals/deal.types.ts:41-54` — ActivityRecord.type has 13 types, none for DMs
- All backend type files — zero references to DM conversations
- `backend/src/features/email/email.types.ts:1` — `InboxChannel = 'email' | 'linkedin' | 'whatsapp'` (type defined but never used for DMs)

**Impact:** No data model to store, track, or query DM conversations. No way to link conversations to deals. No sync state tracking.

---

### EXT-05 — No per-conversation sync control (P0)

**Spec requirement:** Per-conversation toggle "Sync this conversation" visible in popup, default OFF (opt-in). Bulk "sync all" with confirmation. Toggle state persists across sessions. `GET /api/extension/conversations` lists conversations. `PATCH /api/extension/conversations/[source]/[id]` updates sync state.

**Actual state:** The popup (`chrome-extension/src/popup/popup.html` and `popup.ts`) has no conversation list, no toggle UI, no sync controls. It shows: login form, page context detection (LinkedIn profile or Gmail email), Save as Contact/Deal buttons, and manual entry form. No backend endpoints for conversation listing or sync control exist.

**Files checked:**
- `chrome-extension/src/popup/popup.html` — no conversation list element, no toggle elements
- `chrome-extension/src/popup/popup.ts` — no sync state management, no conversation fetching

**Impact:** The core privacy feature — opt-in per conversation — is absent. The entire sync model is missing.

---

## P1 — Significant Spec Requirements Not Implemented

### EXT-06 — No extension-specific auth flow (P1)

**Spec requirement:** Auth flow: user installs extension → popup shows "Sign in" → opens app sign-in page in new tab → app generates extension token → returns to extension via `postMessage` → extension stores token in `chrome.storage.local`.

**Actual state:** Auth is done via manual API key paste. User creates an API key in Settings → API Keys, copies it, and pastes it into the extension popup's "API Key" input field (`chrome-extension/src/popup/popup.ts:80-108`). Validation is done by calling `GET /api-keys` with the key. No dedicated auth page, no `postMessage`, no OAuth-like code exchange.

**Files checked:**
- `chrome-extension/src/popup/popup.ts:80-108` — login via API key input
- `chrome-extension/src/lib/storage.ts` — stores `salesler_api_key` and `salesler_api_url`
- Frontend codebase — no `postMessage` handler for extension auth anywhere

**Impact:** Functional but requires manual copy-paste. No dedicated auth page. No short-lived code exchange as spec requires.

---

### EXT-07 — No ExtensionToken data model (P1)

**Spec requirement:** `ExtensionToken` entity with PK `USER#[userId]`, SK `EXTENSION_TOKEN#[deviceId]`. Attributes: tokenHash (sha256), createdAt, lastUsedAt, userAgent. TTL: 90 days with rotation.

**Actual state:** Extension uses the general-purpose API key system (`backend/src/features/apiKeys/`). API keys have their own data model (`ApiKeyRecord`) with tokenHash, prefix, scopes, createdBy, expiresAt. The API key system provides a subset of the spec's functionality but is not extension-specific and has no `deviceId` or `userAgent` tracking.

**Files checked:**
- `backend/src/features/apiKeys/apiKey.types.ts:1-15` — ApiKeyRecord fields
- `backend/src/features/apiKeys/apiKey.service.ts:25-61` — key creation with 90-day expiry

**Impact:** No per-device tracking. No user-agent logging for extension sessions. Cannot revoke a specific extension instance without revoking the API key used by all extensions.

---

### EXT-08 — No heartbeat endpoint (P1)

**Spec requirement:** `POST /api/extension/heartbeat` returns `{ ok: true, version: string }`. Extension calls periodically to confirm auth still valid; can signal version mismatch to force updates.

**Actual state:** No heartbeat endpoint exists. The extension validates auth only at login time by calling `GET /api-keys` (`chrome-extension/src/popup/popup.ts:71-78`). No periodic auth revalidation. No version mismatch detection. The backend WebSocket heartbeat (`backend/src/lambdas/websocket/default.ts:84-106`) is for WebSocket connections, not the extension.

**Files checked:**
- All 23 backend route files — no heartbeat route
- `chrome-extension/src/popup/popup.ts` — no periodic calls, no version checking

**Impact:** Extension cannot detect token revocation, version mismatches, or server-side changes without a full page reload.

---

### EXT-09 — No periodic DOM polling (P1)

**Spec requirement:** "Poll DOM every 30s when user is on the page" for new message detection. Content scripts should periodically scan for new messages.

**Actual state:** Content scripts are entirely on-demand. They only respond to `GET_PAGE_DATA` messages from the popup (`chrome-extension/src/content/linkedin.ts:86-93`, `chrome-extension/src/content/gmail.ts:80-87`). No `setInterval`, no `MutationObserver`, no periodic polling. Data is scraped once when the user opens the popup.

**Files checked:**
- `chrome-extension/src/content/linkedin.ts` — only `chrome.runtime.onMessage` listener
- `chrome-extension/src/content/gmail.ts` — only `chrome.runtime.onMessage` listener
- `chrome-extension/src/background/service-worker.ts` — only `onInstalled` listener (7 lines total)

**Impact:** No automatic capture. Messages are only scraped when user explicitly opens the extension popup. This defeats the spec's purpose of passive background capture.

---

### EXT-10 — Background service worker is a no-op (P1)

**Spec requirement:** Background service worker handles auth with main app, sends data to backend, manages periodic sync.

**Actual state:** The service worker at `chrome-extension/src/background/service-worker.ts` is 7 lines — it only logs the extension version on install. No auth management, no data sending, no sync orchestration, no message queuing, no retry logic.

**File:** `chrome-extension/src/background/service-worker.ts`
```typescript
chrome.runtime.onInstalled.addListener((details) => {
  const manifest = chrome.runtime.getManifest();
  console.log(`Salesler extension v${manifest.version} installed (${details.reason})`);
});
```

**Impact:** The entire background processing layer described in the spec is absent.

---

### EXT-11 — No offline message queue / retry logic (P1)

**Spec requirement:** "Network failure: messages queued locally, retried later."

**Actual state:** API calls in `chrome-extension/src/lib/api.ts` throw on failure with no retry logic. No offline queue. No `chrome.storage.local` queue for failed requests. No background retry mechanism.

**Files checked:**
- `chrome-extension/src/lib/api.ts:19-49` — single fetch call, throws on non-OK response
- `chrome-extension/src/background/service-worker.ts` — no retry logic

**Impact:** Any network failure during save results in a lost action. User must manually retry.

---

### EXT-12 — No inbox display of DM activities (P1)

**Spec requirement:** "Inbox shows DM activities with X/LinkedIn badges." Messages ingested via extension should appear in the app inbox with platform-specific badges.

**Actual state:** The inbox page (`frontend/src/app/(app)/inbox/page.tsx:27`) defines `InboxChannel = 'email' | 'linkedin' | 'whatsapp'` and has a `ChannelIcon` component (lines 47-53) that renders different icons per channel. However, no DM messages are ever created in the inbox because there is no ingestion endpoint. The `linkedin` channel type exists in the type definition but is never populated by actual data.

**Files checked:**
- `frontend/src/app/(app)/inbox/page.tsx:27,47-53` — channel types and icons exist
- `backend/src/features/email/email.types.ts:1` — `InboxChannel` type includes 'linkedin'
- Backend — no code path creates inbox records with `channel: 'linkedin'`

**Impact:** The inbox infrastructure partially supports DM badges but no data flows through this path.

---

### EXT-13 — Contact source not captured from extension (P1)

**Spec requirement:** Extension-created contacts should be traceable to the extension source.

**Actual state:** The extension sends `source: 'chrome_extension'` in its POST requests (`chrome-extension/src/popup/popup.ts:192,213`), but the backend ignores it. The `createContactSchema` (`backend/src/features/contacts/contact.schemas.ts:3-13`) does not include a `source` field. The service hardcodes `source: 'manual'` (`backend/src/features/contacts/contact.service.ts:65`). Same for deals — `createDealSchema` has no `source` field, service hardcodes `source: 'manual'` (`backend/src/features/deals/deal.service.ts:60`).

**Files checked:**
- `chrome-extension/src/popup/popup.ts:185-193` — sends `source: 'chrome_extension'`
- `backend/src/features/contacts/contact.schemas.ts:3-13` — no `source` field in schema
- `backend/src/features/contacts/contact.service.ts:65` — hardcoded `source: 'manual'`
- `backend/src/features/deals/deal.service.ts:60` — hardcoded `source: 'manual'`
- `backend/src/features/contacts/contact.types.ts:15` — source enum: `'auto_email' | 'manual' | 'imported'`

**Impact:** Extension-created contacts and deals are indistinguishable from manually created ones. No analytics possible on extension-driven pipeline contribution. The `source: 'chrome_extension'` sent by the extension is silently stripped by Zod validation.

---

### EXT-14 — No extension auth endpoint (P1)

**Spec requirement:** `POST /api/extension/auth` — receives `{ code }` (short-lived code from main app sign-in), returns `{ extensionToken, userId, workspaceId }`.

**Actual state:** No such endpoint exists. Auth is done via pre-existing API key system. The extension sends the raw API key as a Bearer token, and the `authenticate` middleware (`backend/src/lambdas/api/middleware/authenticate.ts:29-49`) resolves it via SHA-256 hash lookup.

**Impact:** No dedicated extension auth flow. No short-lived code exchange. API keys must be manually created and pasted.

---

### EXT-15 — No conversation listing endpoint (P1)

**Spec requirement:** `GET /api/extension/conversations` returns `[{ source, conversationId, participant, lastMessageAt, isSynced }]`.

**Actual state:** No such endpoint exists. No backend data model for conversations.

---

### EXT-16 — No conversation sync toggle endpoint (P1)

**Spec requirement:** `PATCH /api/extension/conversations/[source]/[id]` accepts `{ isSynced: bool }`.

**Actual state:** No such endpoint exists.

---

### EXT-17 — No rate limiting for extension ingestion (P1)

**Spec requirement:** "Backend rate limits per user: max 1000 captured messages/day."

**Actual state:** No extension-specific rate limiting. The general API has no per-user daily message cap. No middleware in `backend/src/lambdas/api/middleware/` implements rate limiting for extension operations.

**Impact:** No protection against excessive extension usage or runaway DOM polling.

---

### EXT-18 — No Gmail (email) DM capture in spec, Gmail in implementation (P1)

**Spec requirement:** The spec describes capturing DMs from Twitter and LinkedIn messaging pages. Gmail/email is **not mentioned** in the extension spec — email ingestion is handled separately via IMAP (Feature 06).

**Actual state:** The extension includes a Gmail content script (`chrome-extension/src/content/gmail.ts`) that scrapes email subject, sender name, and sender email from the Gmail web UI. The manifest includes `mail.google.com` in host_permissions.

**Files checked:**
- `chrome-extension/manifest.json:9` — `"https://mail.google.com/*"`
- `chrome-extension/src/content/gmail.ts` — full Gmail DOM scraping implementation
- `plan/features/12-chrome-extension.md` — no mention of Gmail

**Impact:** Implementation deviates from spec by including Gmail and excluding Twitter. Gmail email capture from the extension is redundant with the existing IMAP integration.

---

### EXT-19 — Missing `x.com` host permissions in manifest (P1)

**Spec requirement:** "Manifest permissions minimal: x.com, linkedin.com only."

**Actual state:** Manifest host_permissions (`chrome-extension/manifest.json:7-10`):
```json
"host_permissions": [
  "https://*.linkedin.com/*",
  "https://mail.google.com/*"
]
```

`x.com` is entirely absent. `mail.google.com` is present but not in spec.

---

### EXT-20 — No AI classification of extension-captured data (P1)

**Spec requirement:** "Backend processes like email: classify, create deal/contact, push to inbox" — Messages from extension should go through the same AI classification pipeline as emails (Feature 10).

**Actual state:** Extension calls `POST /contacts` and `POST /deals` directly, bypassing AI classification entirely. No EventBridge events are published for extension data. The AI classification pipeline (`backend/src/features/ai/emailClassification.service.ts`) only handles email records.

**Impact:** No intelligent deal scoring, no auto-stage assignment, no classification confidence tracking for extension-created items.

---

### EXT-21 — No tier enforcement on extension (P1)

**Spec requirement:** "Tier availability: Solo, Pro, Team (not Free)."

**Actual state:** The extension uses API key auth which inherits the workspace tier at key creation time (`backend/src/features/apiKeys/apiKey.service.ts:43`). However, the `/contacts` and `/deals` endpoints do not have `requireTier` middleware — they are accessible to all tiers including Free. No extension-specific tier check exists.

**Files checked:**
- `backend/src/lambdas/api/routes/contact.routes.ts` — no `requireTier` middleware
- `backend/src/lambdas/api/routes/deal.routes.ts` — no `requireTier` middleware
- API key service — stores tier snapshot but doesn't enforce it on general endpoints

**Impact:** Free tier users can use the extension to create contacts and deals, violating the spec's tier restriction.

---

## P2 — Spec Deviations, Missing Fields, Partial Implementations

### EXT-22 — Extension description mismatches spec (P2)

**Spec:** "Browser extension that captures X (Twitter) DMs and LinkedIn DMs into the app inbox/pipeline."
**Manifest:** `"description": "Save contacts and deals from LinkedIn and Gmail"` (`chrome-extension/manifest.json:6`)

### EXT-23 — No attachment URL capture (P2)

**Spec requirement:** "Attachments URLs captured (not files)."
**Actual state:** No attachment handling in either content script.

### EXT-24 — No self-message filtering (P2)

**Spec requirement:** "Messages from self filtered out."
**Actual state:** No message capture at all, so no filtering exists.

### EXT-25 — No LinkedIn company affiliation/role in capture (P2)

**Spec requirement:** "LinkedIn-specific data: company affiliation, role."
**Actual state:** The LinkedIn content script captures headline and parses company from it (`chrome-extension/src/content/linkedin.ts:38-47`), but this is from the profile page, not from DM conversation metadata.

### EXT-26 — No conversation list in popup (P2)

**Spec requirement:** "Conversation list with sync toggle" in popup UI.
**Actual state:** Popup shows page context card, save buttons, and manual entry form. No conversation list.

### EXT-27 — No recent activity log in popup (P2)

**Spec requirement:** "Recent activity log" in popup UI.
**Actual state:** No activity log. Only a temporary status message that auto-hides after 3 seconds (`chrome-extension/src/popup/popup.ts:50-57`).

### EXT-28 — No auth expiry detection and re-login prompt (P2)

**Spec requirement:** "Auth expiry: prompt re-login in popup."
**Actual state:** No periodic auth check. If the API key expires, the next API call will fail with a generic error. No specific UI for re-authentication prompting. API keys have a 90-day TTL (`backend/src/features/apiKeys/apiKey.service.ts:32`) with expiry check (`apiKey.service.ts:98`), but the extension shows a generic error message, not a re-login prompt.

### EXT-29 — No version check / forced update mechanism (P2)

**Spec requirement:** "Extension version check forces update" when DOM parsers break. Heartbeat can signal version mismatch.
**Actual state:** No version checking. Background service worker doesn't communicate with backend about version.

### EXT-30 — No group DM handling (P2)

**Spec requirement:** "Conversation with multiple participants (group DM): capture but flag; treat carefully."
**Actual state:** No DM capture, no group DM handling.

### EXT-31 — No platform sign-in detection (P2)

**Spec requirement:** "User logs out of X/LinkedIn: content script can't read DMs; show 'Please sign in to X' in extension popup."
**Actual state:** No platform session detection. Content scripts silently return `{ type: 'unknown' }` when they can't parse data.

### EXT-32 — No DOM error logging to backend (P2)

**Spec requirement:** "DOM structure change: extension logs error, doesn't crash."
**Actual state:** Content scripts use try/catch and return `unknown` type on failure (`chrome-extension/src/content/linkedin.ts:81-83`). Errors are silently swallowed. No logging to backend or console error reporting.

### EXT-33 — Popup shows "unknown" with no guidance (P2)

**Spec requirement:** "Extension installed but not signed in to main app: popup directs to sign in."
**Actual state:** When on an unsupported page, the popup hides the context card and actions silently (`chrome-extension/src/popup/popup.ts:162-165`). No helpful message like "Navigate to a LinkedIn profile or Gmail email to get started."

### EXT-34 — No contact deduplication on save (P2)

**Spec requirement:** "Same person on X + LinkedIn + email: matched by display name + profile URL heuristics; merge prompt."
**Actual state:** Extension saves contacts with no deduplication check. No merge prompt. No profile URL matching. Repeated saves of the same LinkedIn profile create duplicate contacts.

### EXT-35 — No `contactEmail` field for LinkedIn contacts (P2)

**Actual state:** When saving a LinkedIn contact, the extension sends `email: ''` (empty string, `chrome-extension/src/popup/popup.ts:188`). The backend `createContactSchema` requires `email: z.string().email()` (`backend/src/features/contacts/contact.schemas.ts:6`). This means LinkedIn contact saves will **fail validation** because an empty string is not a valid email.

**Impact:** The "Save as Contact" button for LinkedIn profiles likely throws a validation error since LinkedIn profiles don't expose email addresses.

### EXT-36 — No `contactEmail` field in deal creation (P2)

**Actual state:** Extension sends `contactEmail` when saving a deal from Gmail (`chrome-extension/src/popup/popup.ts:211`), but `createDealSchema` (`backend/src/features/deals/deal.schemas.ts:3-14`) has no `contactEmail` field. The field is silently stripped by Zod.

### EXT-37 — Scopes don't include extension-specific operations (P2)

**Actual state:** API key default scopes are `['contacts:read', 'contacts:write', 'deals:read', 'deals:write']` (`backend/src/features/apiKeys/apiKey.service.ts:10-15`). No extension-specific scopes. No scope enforcement middleware on contact/deal routes.

### EXT-38 — CORS not configured for extension origin (P2)

**Actual state:** Backend CORS in `app.ts` is configured for `APP_URL` and `ADMIN_URL` only. Chrome extension requests come from `chrome-extension://[id]` origin. However, this may not be an issue because Chrome extension `fetch` calls bypass CORS by default when the host is in `host_permissions`. Still, this should be verified.

---

## P3 — Polish, Edge Cases, Compliance

### EXT-39 — No privacy statement in extension popup (P3)

**Spec requirement:** "Extension popup clearly states 'Only conversations you enable are synced'."
**Actual state:** No privacy statement anywhere in the popup HTML.

### EXT-40 — Non-minimal permissions (P3)

**Spec requirement:** "Manifest permissions minimal: x.com, linkedin.com only."
**Actual state:** Permissions include `activeTab` and host permissions for `linkedin.com` and `mail.google.com`. The `activeTab` permission is broader than necessary if only specific sites are targeted.

### EXT-41 — No non-DM page content guard (P3)

**Spec requirement:** "No content from non-DM pages captured."
**Actual state:** The LinkedIn content script runs on ALL `linkedin.com` pages (manifest matches `https://*.linkedin.com/*`). While it only returns data from profile pages, the content script is injected into every LinkedIn page including feed, search results, and settings.

### EXT-42 — Performance: no DOM scan timing (P3)

**Spec requirement:** "DOM scan: <100ms on conversation list."
**Actual state:** No performance measurement. Content scripts do synchronous DOM queries without timing.

### EXT-43 — Performance: no memory footprint monitoring (P3)

**Spec requirement:** "Extension memory footprint: <50MB."
**Actual state:** No memory monitoring or limits.

### EXT-44 — No content script for x.com/messages (P3)

**Spec requirement:** "Extension activates on x.com/messages."
**Actual state:** No x.com content script entry in manifest's content_scripts array.

### EXT-45 — No icon128.png retina quality check (P3)

**Spec note:** Icons at 16, 48, 128px exist in `chrome-extension/icons/`. Content and quality not verified (binary files).

### EXT-46 — Build output not gitignored (P3)

**Actual state:** `chrome-extension/dist/` directory contains compiled output and is tracked in git. Should be in `.gitignore`.

### EXT-47 — No test infrastructure (P3)

**Spec has 7 test scenarios.** No test files exist in the extension directory. No testing framework configured in `package.json`.

### EXT-48 — No LinkedIn messaging URL detection (P3)

**Spec requirement:** Content script should activate specifically on `linkedin.com/messaging`.
**Actual state:** Content script activates on all `linkedin.com/*` URLs and checks for profile page pattern `/in/[^/]+/` only.

### EXT-49 — Deal creation schema rejects extension payload (P3)

**Actual state:** Extension sends `{ name, contactName, contactEmail, source }` for deals (`chrome-extension/src/popup/popup.ts:209-214`). Backend `createDealSchema` (`backend/src/features/deals/deal.schemas.ts:3-14`) requires `stage` field (`z.string().min(1)`). The extension does not send `stage`, so deal creation will **fail validation**.

### EXT-50 — No "Token revoked from main app" handling (P3)

**Spec requirement:** "Token revoked from main app (security): extension shows auth error, prompts re-login."
**Actual state:** If API key is revoked, next API call fails with 401. Extension shows generic error, no re-login prompt.

### EXT-51 — No cross-platform contact matching (P3)

**Spec requirement:** "Same person on X + LinkedIn + email: matched by display name + profile URL heuristics."
**Actual state:** No matching logic exists anywhere.

### EXT-52 — No 1000 conversations pagination (P3)

**Spec requirement:** "User has 1000 conversations: only show recent 50 in popup."
**Actual state:** No conversation list, no pagination.

---

## Summary by Category

### Backend

| Component | Spec Requirement | Status |
|-----------|-----------------|--------|
| `POST /api/extension/auth` | Extension auth with short-lived code | **NOT IMPLEMENTED** |
| `POST /api/extension/ingest` | DM message ingestion | **NOT IMPLEMENTED** |
| `GET /api/extension/conversations` | List tracked conversations | **NOT IMPLEMENTED** |
| `PATCH /api/extension/conversations/[source]/[id]` | Toggle sync per conversation | **NOT IMPLEMENTED** |
| `POST /api/extension/heartbeat` | Auth check + version check | **NOT IMPLEMENTED** |
| `ExtensionToken` data model | Per-device token with TTL | **NOT IMPLEMENTED** (uses API keys) |
| `DmConversation` data model | Conversation tracking entity | **NOT IMPLEMENTED** |
| Activity types: `twitter_dm_*`, `linkedin_dm_*` | DM activity tracking | **NOT IMPLEMENTED** |
| AI classification of DMs | Same pipeline as email | **NOT IMPLEMENTED** |
| Rate limit: 1000 messages/day | Per-user daily cap | **NOT IMPLEMENTED** |
| `source: 'chrome_extension'` accepted | Contact/deal source tracking | **NOT IMPLEMENTED** (stripped by schema) |
| Tier enforcement on extension | Solo/Pro/Team only | **NOT IMPLEMENTED** on contact/deal routes |

### Chrome Extension

| Component | Spec Requirement | Status |
|-----------|-----------------|--------|
| Twitter content script | `x.com/messages` DOM scraping | **NOT IMPLEMENTED** |
| LinkedIn DM content script | `linkedin.com/messaging` DOM scraping | **NOT IMPLEMENTED** (profile scraping instead) |
| Gmail content script | Not in spec | **IMPLEMENTED** (deviates from spec) |
| Background service worker | Auth, sync, queue management | **STUB ONLY** (7 lines) |
| Popup: conversation list + toggles | Per-conversation sync control | **NOT IMPLEMENTED** |
| Popup: recent activity log | Activity history | **NOT IMPLEMENTED** |
| Auth flow via postMessage | OAuth-like code exchange | **NOT IMPLEMENTED** (API key paste instead) |
| Periodic DOM polling (30s) | Automatic message detection | **NOT IMPLEMENTED** |
| Offline queue + retry | Network resilience | **NOT IMPLEMENTED** |
| Version check / forced update | DOM parser maintenance | **NOT IMPLEMENTED** |
| Privacy statement | Explicit data control messaging | **NOT IMPLEMENTED** |

### Frontend (Main App)

| Component | Spec Requirement | Status |
|-----------|-----------------|--------|
| Inbox DM badges (X/LinkedIn) | Platform-specific icons on DM items | **PARTIAL** (ChannelIcon exists but no data) |
| Extension setup instructions | Onboarding guidance | **IMPLEMENTED** (API Keys page) |
| Extension auth page | Token exchange page | **NOT IMPLEMENTED** |

---

## Critical Validation Bugs

These are issues where the extension's actual API calls will fail against the current backend:

1. **EXT-35: LinkedIn contact save fails** — Extension sends `email: ''` but schema requires valid email (`z.string().email()`)
2. **EXT-49: Deal save fails** — Extension doesn't send required `stage` field (`z.string().min(1)`)
3. **EXT-13: Source field silently dropped** — Extension sends `source: 'chrome_extension'` but schema strips unknown fields, service hardcodes `'manual'`
4. **EXT-36: contactEmail silently dropped** — Extension sends `contactEmail` but field doesn't exist in deal schema

---

## Implementation vs Spec Gap Score

| Area | Spec Coverage | Implementation Coverage | Gap |
|------|---------------|------------------------|-----|
| Twitter DM Capture | 100% | 0% | **100%** |
| LinkedIn DM Capture | 100% | 0% | **100%** |
| Backend Endpoints | 5 endpoints specified | 0 implemented | **100%** |
| Data Models | 2 entities specified | 0 implemented | **100%** |
| Auth Flow | Full OAuth-like flow | API key paste only | **~80%** |
| Popup UI | Conversation list + toggles | Save buttons only | **~85%** |
| Background Worker | Full sync orchestration | Install log only | **~95%** |
| AI Classification | Full pipeline reuse | None | **100%** |
| Resilience | Queue + retry + DOM fallback | None | **100%** |
| Privacy Controls | Per-conversation opt-in | None | **100%** |

**Overall spec compliance: ~5%** — The extension exists and can authenticate via API keys, but fulfills almost none of the spec's functional requirements. The implementation is a different product (LinkedIn profile/Gmail scraper) rather than the specified DM capture tool.
