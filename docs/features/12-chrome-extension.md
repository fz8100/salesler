# Feature: Chrome Extension (X + LinkedIn DMs)

**Category:** Integrations / Multi-channel
**Tier availability:** Solo, Pro, Team (not Free)
**Status:** v1
**Build sprint:** Sprint 4
**Related screens:** Screen 11 (Inbox) - displays captured DMs
**Dependencies:** Authentication, Aggregated Inbox

---

## Overview

Browser extension that captures X (Twitter) DMs and LinkedIn DMs into the app inbox/pipeline. X and LinkedIn don't offer official DM APIs to third parties, so we use a content-script extension that reads DMs in the user's browser session and sends them to our backend.

## Goals

- **Business:** Major differentiator — no CRM captures X/LinkedIn DMs natively. Founders increasingly sell via DMs.
- **User:** Stop manually copying DMs into CRM; auto-sync via extension
- **Technical:** Reliable DOM parsing despite Twitter/LinkedIn UI changes; respect rate limits to avoid platform bans

## User Stories

- As a founder, I want my X DMs with prospects auto-captured to my pipeline
- As a B2B seller, I want my LinkedIn DMs synced
- As a user, I want to choose which conversations to sync (not all of them)
- As a privacy-conscious user, I want clear control over what's read

## Detailed Behavior

### Extension Architecture

```
┌─────────────────────────────────────────────────┐
│ Chrome Extension                                │
│                                                  │
│ Background Service Worker                       │
│   - Auth with main app (OAuth-like token)      │
│   - Sends data to backend                       │
│                                                  │
│ Content Scripts:                                │
│   - twitter-dms.js (runs on x.com/messages)    │
│   - linkedin-dms.js (runs on linkedin.com/    │
│      messaging)                                 │
│                                                  │
│ Popup UI:                                       │
│   - Login status                                │
│   - Conversation list with sync toggle          │
│   - Recent activity log                         │
└─────────────────────────────────────────────────┘
              ↓ HTTPS POST
       Backend /api/extension/ingest
```

### Auth Flow
1. User installs extension from Chrome Web Store
2. Popup shows "Sign in"
3. Opens app sign-in page in new tab
4. App generates extension token, returns to extension via postMessage
5. Extension stores token in chrome.storage.local
6. All subsequent requests use this token

### DM Capture (X)

```
On x.com/messages page load:
1. Find conversation list in DOM
2. For each conversation: extract participant handle, last message preview
3. If user enabled sync for conversation, periodically poll for new messages
4. New message detected:
   - Extract: handle, displayName, message text, timestamp, attachments URLs
   - POST to /api/extension/ingest with payload
5. Backend processes like email: classify, create deal/contact, push to inbox
```

### DM Capture (LinkedIn)
Similar pattern, parsing LinkedIn messaging DOM:
- Find conversations panel
- Extract participant + message data
- Send to backend

### Sync Control
- Per-conversation toggle: "Sync this conversation"
- Default: OFF (opt-in per conversation to respect privacy)
- Bulk action: "Sync all conversations" with confirmation

### Rate Limiting
- Poll DOM every 30s when user is on the page
- Don't make XHR calls to Twitter/LinkedIn APIs (use only their UI's loaded data)
- Backend rate limits per user: max 1000 captured messages/day

## Acceptance Criteria

### Installation & Auth
- [ ] Extension installable from Chrome Web Store
- [ ] First-run flow guides user to sign in
- [ ] Token stored in chrome.storage.local (not localStorage)
- [ ] Logout button revokes token, clears local data

### X DM Capture
- [ ] Extension activates on x.com/messages
- [ ] Conversation list parsed correctly
- [ ] New messages detected within 30s of arrival
- [ ] Sender handle, display name, timestamp captured
- [ ] Attachments URLs captured (not files)
- [ ] Messages from self filtered out

### LinkedIn DM Capture
- [ ] Same as X for linkedin.com/messaging URL
- [ ] LinkedIn-specific data: company affiliation, role

### Sync Control
- [ ] Per-conversation toggle visible in extension popup
- [ ] Toggle state persists across sessions
- [ ] Bulk "sync all" with explicit confirmation
- [ ] Off-by-default for all new conversations

### Backend Integration
- [ ] POST /api/extension/ingest receives messages
- [ ] Messages classified via Feature 10 (same email classification logic)
- [ ] Deal/contact creation same flow as email
- [ ] Inbox shows DM activities with X/LinkedIn badges

### Resilience
- [ ] DOM structure change in X/LinkedIn: extension logs error, doesn't crash
- [ ] Network failure: messages queued locally, retried later
- [ ] Auth expiry: prompt re-login in popup

### Privacy
- [ ] Extension popup clearly states "Only conversations you enable are synced"
- [ ] Manifest permissions minimal: x.com, linkedin.com only
- [ ] No content from non-DM pages captured

## API Contracts

```
# Backend endpoints called by extension

POST /api/extension/auth
Request:  { code }  # short-lived code from main app sign-in
Response: { extensionToken, userId, workspaceId }

POST /api/extension/ingest
Headers:  Authorization: Bearer {extensionToken}
Request:  {
  source: 'twitter_dm' | 'linkedin_dm',
  conversationId: string,  # platform's conversation ID
  participant: { handle, displayName, profileUrl },
  message: { text, timestamp, attachmentUrls? },
  thread: [previous_messages_summary]?
}
Response: { activityId, dealId?, contactId? }

GET /api/extension/conversations
Response: [{ source, conversationId, participant, lastMessageAt, isSynced }]
# Lists conversations extension has reported on

PATCH /api/extension/conversations/[source]/[id]
Request:  { isSynced: bool }
Response: { success }

POST /api/extension/heartbeat
Response: { ok: true, version: string }
# Extension calls periodically to confirm auth still valid; can also signal version mismatch
```

## Data Model

```
ExtensionToken
PK: USER#[userId]
SK: EXTENSION_TOKEN#[deviceId]
Attributes:
  - tokenHash (sha256)
  - createdAt, lastUsedAt
  - userAgent
TTL: 90 days (rotate)

DmConversation
PK: WORKSPACE#[id]
SK: DM_CONV#[source]#[conversationId]
Attributes:
  - source: 'twitter_dm' | 'linkedin_dm'
  - conversationId
  - participantHandle, participantName
  - isSynced (bool)
  - lastMessageAt
  - dealId (if linked)
  - contactId

# Messages stored as Activity (existing model from Feature 06)
Activity.type = 'twitter_dm_received' | 'linkedin_dm_received' | etc.
```

## Edge Cases

- **X changes DM page structure:** content script parser breaks; user sees no new messages; extension version check forces update
- **User has 1000 conversations:** only show recent 50 in popup; backend can scale
- **Same person on X + LinkedIn + email:** matched by display name + profile URL heuristics; merge prompt to user
- **DM with attachment (image, file):** capture URL; if URL requires auth (X/LinkedIn session), backend can't fetch; show "Attachment in original platform"
- **Conversation with multiple participants (group DM):** capture but flag; treat carefully
- **User logs out of X/LinkedIn:** content script can't read DMs; show "Please sign in to X" in extension popup
- **Extension installed but not signed in to main app:** popup directs to sign in
- **Token revoked from main app (security):** extension shows auth error, prompts re-login

## Testing Steps

### Test 1: Install & Auth
1. Install extension from local unpacked build
2. Click extension icon → Popup shows "Sign in"
3. Click → opens app login page
4. Sign in
5. Verify: popup updates to show signed-in state
6. Verify: token stored in chrome.storage

### Test 2: X DM Capture
1. Visit x.com/messages
2. Open a conversation with external user
3. In extension popup: toggle sync ON for this conversation
4. Have external user send new DM
5. Wait up to 30s
6. Verify: backend received message via /api/extension/ingest
7. Verify: appears in app inbox

### Test 3: LinkedIn DM Capture
Same as Test 2 but on linkedin.com/messaging

### Test 4: Sync Off by Default
1. Visit x.com/messages with 10 conversations
2. Check extension popup conversation list
3. Verify: all toggles OFF by default
4. Verify: no messages auto-captured

### Test 5: Token Expiry
1. Sign in via extension
2. Manually expire token in DB
3. Trigger extension activity
4. Verify: extension shows auth error
5. Verify: re-login prompt works

### Test 6: DOM Parser Resilience
1. Modify X DOM structure (mock in test env)
2. Trigger extension scan
3. Verify: extension logs error to console
4. Verify: doesn't crash, doesn't send malformed data to backend

### Test 7: Rate Limit
1. Mock extension sending 1500 messages in a day
2. Verify: backend rejects after 1000 with 429
3. Verify: extension queues + retries next day

## Performance Targets

- DOM scan: <100ms on conversation list
- New message detection: within 30s
- Extension memory footprint: <50MB
- Backend ingest: <500ms

## Out of Scope (v2+)

- Reply from app back to X/LinkedIn (would require sending via DOM injection — fragile) — v2 or never
- Capture from other platforms (Telegram Web, WhatsApp Web) — v2
- Firefox/Safari versions — v2
- iOS Safari content extension — v2
- Real-time DM via official APIs (if X/LinkedIn ever offer them) — v2
- Capture from non-DM contexts (X replies, LinkedIn comments) — v2
- Sentiment analysis on DMs — v2

## Notes

- **DOM parsing is fragile:** budget time for maintenance as X/LinkedIn change their UIs
- **Version check is important:** when extension version mismatches backend expectations, force user to update
- **No reply functionality in v1:** writing DMs via DOM injection is even more fragile than reading; document as "view only" capture
- **Permissions matter for Chrome Web Store approval:** be minimal; only `*.x.com/*` and `*.linkedin.com/*` host permissions
- **Manifest V3:** required for new submissions; use service worker (not background page)
- **Distinguish from spam tools:** marketing must clarify this is for capturing YOUR conversations, not scraping prospects
- **Privacy framing:** "We only read DMs you explicitly enable. No browsing history, no email, no posts."
- **Long-term risk:** X/LinkedIn could ban extensions that automate; mitigate by NOT calling internal APIs (only read rendered DOM = same as user reading)
