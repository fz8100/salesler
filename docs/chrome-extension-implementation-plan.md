# Chrome Extension Implementation Plan

**Created:** 2026-06-10
**Spec Reference:** `plan/features/12-chrome-extension.md`
**Audit Reference:** `docs/chrome-extension-audit.md`
**Status:** Pending Approval
**Total Findings to Fix:** 52 (5 P0, 16 P1, 17 P2, 14 P3)

---

## Context

The Chrome extension spec requires a DM capture tool for Twitter (X) and LinkedIn messaging. The audit found the current implementation is a LinkedIn profile scraper + Gmail email scraper with zero backend support for DM ingestion. This plan transforms it into the spec-compliant DM capture system while retaining the existing profile/email scraping as supplementary features.

---

## Phase 1: Backend Foundation — Extension Feature Module

Addresses: EXT-03, EXT-04, EXT-05, EXT-08, EXT-14, EXT-15, EXT-16, EXT-17, EXT-21

### Task 1.1 — Create extension types
- [ ] Create `backend/src/features/extension/extension.types.ts`
- Defines: `DmSource`, `DmConversationRecord`, `DmMessageRecord`
- DDB keys: `PK: WS#<workspaceId>`, `SK: DM_CONV#<source>#<conversationId>` and `SK: DM_MSG#<source>#<conversationId>#<reverseTimestamp>#<messageId>`

### Task 1.2 — Create extension repository
- [ ] Create `backend/src/features/extension/extension.repository.ts`
- Methods: `upsertConversation`, `getConversation`, `listConversations`, `updateConversationSync`, `createMessage`, `getMessageByPlatformId`, `listMessagesByConversation`
- Pattern: Same DDB PutCommand/QueryCommand/UpdateCommand as `slack.repository.ts`

### Task 1.3 — Create extension schemas
- [ ] Create `backend/src/features/extension/extension.schemas.ts`
- Zod schemas: `ingestSchema`, `updateConversationSchema`, `heartbeatSchema`
- Ingest payload: `{ source, conversationId, participant: { handle, displayName, profileUrl?, company?, role? }, message: { text, timestamp, attachmentUrls?, messageId?, isFromSelf }, isGroup }`

### Task 1.4 — Create extension service
- [ ] Create `backend/src/features/extension/extension.service.ts`
- `ingestMessage(ctx, input)` — Rate limit (1000/day) → upsert conversation → check isSynced → idempotency check → store message → skip self-messages → auto-create contact → create activity → publish EventBridge `extension.dm_received` → publish realtime `DM_RECEIVED`
- `listConversations(ctx, limit, cursor)` — Query DM_CONV# records
- `updateConversation(ctx, source, conversationId, input)` — Toggle isSynced
- `heartbeat(ctx, version)` — Return `{ ok, version, updateRequired }`
- Reuses: `checkRateLimit`, `publishEvent`, `publishRealtimeEvent`, `contactAutoCreateService` pattern, `activityRepository.create`

### Task 1.5 — Create extension controller
- [ ] Create `backend/src/features/extension/extension.controller.ts`
- HTTP handlers: `ingest`, `listConversations`, `updateConversation`, `heartbeat`
- Pattern: Same as `slack.controller.ts` — validate with Zod, call service, return response

### Task 1.6 — Create extension routes
- [ ] Create `backend/src/lambdas/api/routes/extension.routes.ts`
- All routes behind `authenticate` + `requireTier('solo')` middleware
- `POST /ingest`, `GET /conversations`, `PATCH /conversations/:source/:id`, `POST /heartbeat`

### Task 1.7 — Mount extension router
- [ ] Modify `backend/src/lambdas/api/app.ts`
- Add: `import { extensionRouter } from './routes/extension.routes'` and `app.use('/extension', extensionRouter)`

---

## Phase 2: Backend Integration — Types, AI Classification, Source Tracking

Addresses: EXT-04, EXT-12, EXT-13, EXT-20, EXT-21, EXT-35, EXT-36, EXT-37, EXT-49

### Task 2.1 — Add DM activity types
- [ ] Modify `backend/src/features/deals/deal.types.ts`
- Add to `ActivityRecord.type` union: `'twitter_dm_received' | 'twitter_dm_sent' | 'linkedin_dm_received' | 'linkedin_dm_sent'`

### Task 2.2 — Add twitter_dm inbox channel
- [ ] Modify `backend/src/features/email/email.types.ts`
- Change InboxChannel to: `'email' | 'linkedin' | 'whatsapp' | 'twitter_dm'`

### Task 2.3 — Update contact source enum
- [ ] Modify `backend/src/features/contacts/contact.types.ts`
- Change source to: `'auto_email' | 'manual' | 'imported' | 'chrome_extension' | 'auto_dm'`
- Same for `CompanyRecord`

### Task 2.4 — Update deal source enum
- [ ] Modify `backend/src/features/deals/deal.types.ts`
- Change `DealRecord.source` to: `'auto_email' | 'manual' | 'imported' | 'chrome_extension' | 'auto_dm'`

### Task 2.5 — Fix contact schema (EXT-35)
- [ ] Modify `backend/src/features/contacts/contact.schemas.ts`
- Make `email` optional: `z.string().email().toLowerCase().trim().optional().or(z.literal(''))`
- Add `source` field: `z.enum(['manual', 'chrome_extension']).optional()`

### Task 2.6 — Fix contact service to use provided source (EXT-13)
- [ ] Modify `backend/src/features/contacts/contact.service.ts`
- Use `input.source ?? 'manual'` instead of hardcoded `'manual'` (line 65)
- Handle empty/missing email (skip ConflictError check when email is empty)

### Task 2.7 — Fix deal schema (EXT-36, EXT-49)
- [ ] Modify `backend/src/features/deals/deal.schemas.ts`
- Make `stage` optional: `z.string().min(1).optional()`
- Add `source`: `z.enum(['manual', 'chrome_extension']).optional()`
- Add `contactEmail`: `z.string().email().optional()`

### Task 2.8 — Fix deal service to use provided source and default stage
- [ ] Modify `backend/src/features/deals/deal.service.ts`
- When `stage` is not provided, default to first non-terminal stage from workspace pipeline
- Use `input.source ?? 'manual'` instead of hardcoded `'manual'` (line 60)
- When `contactEmail` is provided and `contactId` is not, look up existing contact by email and link

### Task 2.9 — Add DM realtime events
- [ ] Modify `backend/src/constants/realtimeEvents.ts`
- Add: `DM_RECEIVED: 'dm.received'`, `DM_CONVERSATION_UPDATED: 'dm.conversation_updated'`

### Task 2.10 — Wire AI classification for DMs
- [ ] Modify `backend/src/lambdas/ai-worker/index.ts`
- Add handler for `source: 'app.extension'`, `detailType: 'extension.dm_received'`
- Classify DM text using same Anthropic Haiku tool pattern as email classification
- If sales confidence >= 0.8, auto-create deal (participant name as deal name, link contact)
- Create activity record on deal timeline

### Task 2.11 — Add extension scopes to API keys (EXT-37)
- [ ] Modify `backend/src/features/apiKeys/apiKey.service.ts`
- Add `'extension:read'`, `'extension:write'` to `DEFAULT_SCOPES` (line 10-15)

---

## Phase 3: Chrome Extension — Content Scripts, Service Worker, Popup

Addresses: EXT-01, EXT-02, EXT-05, EXT-06, EXT-09, EXT-10, EXT-11, EXT-18, EXT-19, EXT-22–EXT-34, EXT-39–EXT-44, EXT-46, EXT-48, EXT-50–EXT-52

### Task 3.1 — Update manifest
- [ ] Modify `chrome-extension/manifest.json`
- Add host_permissions: `https://*.x.com/*`, `https://*.twitter.com/*`
- Add content_scripts entries for `twitter.js` and `linkedin-dm.js` (targeted to /messages and /messaging URLs)
- Replace `activeTab` with `alarms` permission
- Update description to: `"Capture X and LinkedIn DMs into your Salesler pipeline"`

### Task 3.2 — Create Twitter DM content script
- [ ] Create `chrome-extension/src/content/twitter.ts`
- `scrapeConversationList()` — Parse x.com/messages sidebar: extract participant handles, display names, last message preview
- `scrapeActiveConversation()` — Parse open conversation: extract messages with sender, text, timestamp, attachment URLs
- `detectNewMessages(lastKnownIds)` — Compare current messages against known set
- Self-message detection by checking against logged-in user handle
- Responds to: `GET_DM_DATA`, `GET_DM_CONVERSATIONS`, `POLL_NEW_MESSAGES`
- Error resilience: try/catch with `PARSER_ERROR` message to background
- Platform sign-in detection: if auth wall detected, send `PLATFORM_AUTH_REQUIRED`

### Task 3.3 — Create LinkedIn DM content script
- [ ] Create `chrome-extension/src/content/linkedin-dm.ts`
- Same pattern as Twitter but for LinkedIn messaging DOM
- Extract company and role from conversation participant profiles
- Group conversation detection and flagging
- Responds to same message types as Twitter script

### Task 3.4 — Rewrite background service worker
- [ ] Rewrite `chrome-extension/src/background/service-worker.ts`
- **Heartbeat alarm** — every 5 min: POST `/extension/heartbeat`, detect 401 (auth expired), check version mismatch
- **Polling alarm** — every 30s: send `POLL_NEW_MESSAGES` to active DM tabs, receive new messages, add to queue
- **Message queue** — store in `chrome.storage.local`, flush with exponential backoff retry (max 3 attempts)
- **Content script message handler** — receive messages from content scripts, route to queue
- **Auth state management** — track auth expired state, notify popup

### Task 3.5 — Update storage module
- [ ] Modify `chrome-extension/src/lib/storage.ts`
- Add keys: `syncState`, `messageQueue`, `authExpired`, `updateRequired`, `recentActivity`
- Add get/set functions for each

### Task 3.6 — Create message queue module
- [ ] Create `chrome-extension/src/lib/queue.ts`
- `enqueue(message)` — Add to storage queue
- `flush()` — POST each message to `/extension/ingest`, remove on success, mark retry count on failure
- `getQueueSize()` — Return pending count
- Exponential backoff: 1s, 2s, 4s between retries

### Task 3.7 — Update API client
- [ ] Modify `chrome-extension/src/lib/api.ts`
- Add `patch<T>(path, body)` and `del<T>(path)` methods
- Auth expiry detection: if 401, set `authExpired: true` in storage, throw specific error
- Retry wrapper: 3 attempts with backoff for 5xx and network errors

### Task 3.8 — Rewrite popup HTML
- [ ] Rewrite `chrome-extension/src/popup/popup.html`
- Sections: login, auth-expired banner, update-required banner, page context (existing), conversations list with sync toggles, recent activity log, privacy statement, manual entry

### Task 3.9 — Rewrite popup TypeScript
- [ ] Rewrite `chrome-extension/src/popup/popup.ts`
- Login flow (existing, improved with auth expiry check)
- Conversation list: fetch `GET /extension/conversations`, render with toggle switches
- Toggle handler: `PATCH /extension/conversations/:source/:id` with `{ isSynced }`
- "Sync All" button with confirmation
- Recent activity log from `chrome.storage.local`
- Auth expired banner visibility
- Update required banner visibility
- Page context detection (existing LinkedIn profile + Gmail, enhanced with guidance for unknown pages)

### Task 3.10 — Update popup CSS
- [ ] Rewrite `chrome-extension/src/popup/popup.css`
- Add styles for: conversation list, toggle switches, activity log, banners, privacy footer

### Task 3.11 — Update build config
- [ ] Modify `chrome-extension/build.mjs`
- Add entry points: `src/content/twitter.ts` → `content/twitter`, `src/content/linkedin-dm.ts` → `content/linkedin-dm`

### Task 3.12 — Add .gitignore for dist
- [ ] Create or update `chrome-extension/.gitignore`
- Add: `dist/`, `node_modules/`

---

## Phase 4: Frontend Integration

Addresses: EXT-12

### Task 4.1 — Update inbox channel icons
- [ ] Modify `frontend/src/app/(app)/inbox/page.tsx`
- Add `'twitter_dm'` to `InboxChannel` type
- Add Twitter icon case to `ChannelIcon` component

### Task 4.2 — Update deal timeline for DM activities
- [ ] Modify `frontend/src/app/(app)/deals/[id]/DealTimeline.tsx`
- Add DM activity types to `typeIconBg` map (sky colors for Twitter, blue for LinkedIn)
- Add `{ type: 'twitter_dm_received,...', label: 'DMs' }` to `ACTIVITY_TYPE_FILTERS`
- Add DM cases to `ActivityIcon` switch

### Task 4.3 — Update i18n keys
- [ ] Modify `frontend/messages/en.json`
- Update extension description and step text to reflect DM capture
- Add DM-related activity labels

---

## Phase 5: Not Code-Fixable / Separate Effort

| ID | Issue | Resolution |
|----|-------|------------|
| EXT-07 | ExtensionToken data model | API key system is sufficient; deviceId/userAgent tracking deferred |
| EXT-45 | Icon quality | Binary asset verification, not code |
| EXT-47 | Test infrastructure | Testing framework setup is a separate task |

---

## Execution Order

Phases must be executed sequentially (1 → 2 → 3 → 4) because:
- Phase 2 depends on Phase 1 types and repository
- Phase 3 depends on Phase 2 backend endpoints being available
- Phase 4 depends on Phase 2 activity types being defined

Within each phase, tasks are ordered by dependency (types before repository before service before controller before routes).

---

## Verification Checklist

### Backend
- [ ] `POST /extension/ingest` creates conversation + message records, publishes EventBridge event
- [ ] `GET /extension/conversations` returns paginated conversation list
- [ ] `PATCH /extension/conversations/twitter_dm/123` toggles isSynced
- [ ] `POST /extension/heartbeat` returns `{ ok, version, updateRequired }`
- [ ] Rate limit rejects after 1000 messages/day
- [ ] `POST /contacts` with `source: 'chrome_extension'` stores correct source
- [ ] `POST /contacts` with empty email does not fail validation
- [ ] `POST /deals` without `stage` defaults to first pipeline stage
- [ ] `POST /deals` with `contactEmail` links to existing contact
- [ ] AI worker classifies DMs and creates deals for high-confidence sales messages

### Chrome Extension
- [ ] Content script activates on x.com/messages and parses conversation list
- [ ] Content script activates on linkedin.com/messaging and parses conversations
- [ ] Background worker polls every 30s and flushes message queue
- [ ] Background worker sends heartbeat every 5 min and detects auth expiry
- [ ] Popup shows conversation list with working sync toggles
- [ ] Popup shows auth expired banner when token is revoked
- [ ] Popup shows privacy statement
- [ ] Network failures are queued and retried
- [ ] Self-messages are filtered out
- [ ] Group DMs are flagged

### Frontend
- [ ] Inbox shows Twitter DM icon for twitter_dm channel
- [ ] Deal timeline shows DM activities with correct colors and icons
- [ ] DM filter tab works in deal timeline
