# Feature: Gmail Integration (IMAP + OAuth)

**Category:** Integrations
**Tier availability:** All tiers (1 account Free, 3 Solo/Pro, unlimited Team)
**Status:** v1
**Build sprint:** Sprint 2
**Related screens:** Screen 07 (Onboarding), 20 (Integrations Settings)
**Dependencies:** Workspace Management, AWS KMS (credential encryption), EventBridge (sync polling), imapflow library

---

## Overview

Two paths to connect Gmail: **App Password (IMAP)** — primary, no verification limits — and **OAuth** — secondary, 100-user cap until Google verification. Both paths feed the same downstream sync pipeline. App Password is the recommended default because Google's OAuth verification (CASA audit) costs $10K-75K and is deferred to v3+.

## Goals

- **Business:** Reliable email sync without dependency on Google's OAuth verification timeline; unlimited user scale from day 1
- **User:** Connect Gmail in <2 minutes; trust that emails sync reliably; reconnect easily if auth expires
- **Technical:** Bidirectional (read incoming, send outgoing); encrypted credential storage; graceful error recovery

## User Stories

- As a new user, I want to connect Gmail without seeing scary security warnings (IMAP path)
- As a power user, I want to use OAuth if I prefer (faster setup)
- As any user, I want to reply to emails from within the app
- As an admin-conscious user, I want to know exactly what permissions are granted
- As a user, I want to be notified if my connection breaks so I can fix it

## Detailed Behavior

### App Password (IMAP) Connection

**Setup:**
1. User generates app password at myaccount.google.com/apppasswords (requires 2FA enabled)
2. Enters email + 16-char app password in app
3. Server tests IMAP connection via imapflow library:
   - Connect to `imap.gmail.com:993` (TLS)
   - Authenticate with credentials
   - List folders to confirm access
4. On success: encrypt credentials with AWS KMS, store in DynamoDB
5. Trigger initial sync (last 30 days)

**Ongoing sync:**
- EventBridge schedule polls every 60 seconds per active integration
- IMAP IDLE not used in v1 (use polling for simplicity)
- Fetches new messages by UID > last_uid
- Push events via WebSocket as messages arrive

**Sending:**
- Replies sent via SMTP (`smtp.gmail.com:587`, STARTTLS)
- Uses same app password credentials
- Records sent message in our DB + in user's Gmail Sent folder

### OAuth Connection

**Setup:**
1. User clicks "Connect with Google" → redirect to Google OAuth
2. Scopes requested: `https://www.googleapis.com/auth/gmail.modify` (read + send)
3. User sees "unverified app" warning (pre-CASA), must click "Advanced" → "Continue"
4. Returns with auth code → exchange for access + refresh tokens
5. Store tokens encrypted, fetch user's email address
6. Trigger initial sync

**Ongoing sync:**
- Gmail API push notifications via Pub/Sub topic (v1.5) OR polling fallback (v1)
- v1: poll Gmail API `users.messages.list` with `historyId` for incremental sync
- Refresh token used to maintain access token (auto-refresh before expiry)

**Sending:**
- Send via Gmail API `users.messages.send`
- Same tokens

### Both Paths: Sync Pipeline

```
New email detected
  ↓
Fetch headers + body
  ↓
AI classify (Haiku): sales-related? confidence?
  ↓
If sales-related:
  ↓
Extract: sender, subject, body, attachments
  ↓
Match to existing contact (by email) OR create new
  ↓
Match to existing deal OR create new (if confidence > 0.7)
  ↓
Create Activity record
  ↓
Push to client via WebSocket
```

## Acceptance Criteria

### App Password Setup
- [ ] "Test Connection" button must succeed before allowing save
- [ ] Invalid credentials show specific error from IMAP server
- [ ] Successful test shows: "Connected — found N messages in your inbox"
- [ ] Credentials encrypted with AWS KMS before DynamoDB write
- [ ] Email + app password never appear in API responses after save
- [ ] User can have multiple IMAP accounts connected (subject to tier limit)
- [ ] Disconnecting removes credentials + stops sync

### OAuth Setup
- [ ] OAuth state parameter validated (CSRF protection)
- [ ] User capacity counter visible (e.g., "73/100")
- [ ] Card hidden if at 100-user cap AND user not already connected
- [ ] Scopes requested match documented set; refused scopes → error fallback to IMAP
- [ ] Refresh token stored encrypted
- [ ] Access token auto-refreshes before expiry
- [ ] Connection persists for 6 months without re-auth (refresh token lifetime)

### Sync Operations
- [ ] Initial sync: last 30 days, in chronological order
- [ ] Polling: every 60 seconds via EventBridge for IMAP
- [ ] New messages appear in inbox within 90 seconds of receipt
- [ ] Sync deduplicates by Message-ID (no duplicate activities)
- [ ] Threading via References + In-Reply-To headers
- [ ] HTML and plain text both parsed; HTML sanitized before display
- [ ] Attachments referenced (not downloaded by default, fetched on click)
- [ ] Sync errors logged with retry queue (exponential backoff)

### Sending
- [ ] Reply UI in app sends via user's connected account
- [ ] SMTP send appears in Gmail Sent folder
- [ ] Threading preserved in reply (In-Reply-To, References set correctly)
- [ ] Failed send: error message + draft preserved
- [ ] Optional signature appended (from /settings/profile)

### Error Handling
- [ ] Auth failure: integration status → 'error', user sees in-app banner
- [ ] Banner action: "Reconnect" button → re-do setup flow
- [ ] Email sent to user when integration first errors (alert)
- [ ] Errors logged for support diagnostic
- [ ] Sync error during polling: skip cycle, retry next, log; alert user after 3 consecutive failures

### Multi-Account
- [ ] User can connect 1 (Free), 3 (Solo/Pro), or unlimited (Team) accounts
- [ ] Each account independently configurable
- [ ] Inbox aggregates across all connected accounts
- [ ] Reply uses original recipient's matching account by default
- [ ] User can specify which account to send from in compose

## API Contracts

```
POST /api/integrations/gmail-imap/test
Request:  { email, appPassword }
Response: { success: true, messagesFound: number }
        | { success: false, code: 'auth_failed' | 'imap_disabled' | '2fa_not_enabled' | 'unknown' }

POST /api/integrations/gmail-imap/connect
Request:  { email, appPassword }
Response: { integration: { id, type, email, status, connectedAt } }
(Triggers initial sync as background job)

GET /api/auth/google/oauth?scope=gmail
Response: 302 → Google OAuth URL

GET /api/auth/google/callback?code=&state=
Response: 302 → /settings/integrations (or /onboarding if in flow)

DELETE /api/integrations/[integrationId]
Response: { success: true }
(Stops sync, removes credentials)

POST /api/integrations/[integrationId]/sync-now
Response: { syncJobId }
(Triggers immediate sync, returns job to track via WebSocket)

GET /api/integrations/[integrationId]/log
Response: { events: [{ timestamp, type, message, metadata }] }
(Recent sync events for debugging)

PATCH /api/integrations/[integrationId]/config
Request:  { syncFrequencySeconds?, syncLookbackDays?, ... }
Response: { integration }

POST /api/inbox/conversations/[id]/reply
Request:  { body, subject?, sendFromAccountId? }
Response: { message }
Errors:   500 { code: 'send_failed', smtpError }
```

## Data Model

```
Integration (Gmail IMAP)
PK: WORKSPACE#[id]
SK: INTEGRATION#GMAIL_IMAP#[userId]#[email]
Attributes:
  - type: 'gmail_imap'
  - userId
  - email
  - credentialsEncrypted (KMS-encrypted blob)
  - credentialsKmsKeyId
  - status: 'connected' | 'error' | 'disconnected'
  - errorMessage (null unless error)
  - lastSyncAt
  - lastSyncedUid (highest IMAP UID processed)
  - syncFrequencySeconds (default 60)
  - syncLookbackDays (default 30)
  - connectedAt
  - statsLast7Days: { emailsRead, dealsCreated, contactsCreated }

Integration (Gmail OAuth)
PK: WORKSPACE#[id]
SK: INTEGRATION#GMAIL_OAUTH#[userId]#[email]
Attributes:
  - type: 'gmail_oauth'
  - userId, email
  - accessTokenEncrypted, accessTokenExpiresAt
  - refreshTokenEncrypted
  - googleHistoryId (for incremental sync)
  - scopes (granted, may differ from requested)
  - ... same status/sync fields as IMAP

SyncEvent
PK: WORKSPACE#[id]
SK: SYNCEVENT#[integrationId]#[timestamp]
Attributes:
  - type: 'sync_complete' | 'sync_failed' | 'auth_expired' | 'reconnect_needed'
  - emailsProcessed
  - errorMessage
TTL: 30 days
```

## AI Prompts (Sync Pipeline)

See Feature 17 (Email Classification) for full prompt. Sync triggers classification, classification feeds Auto-Built Pipeline (Feature 06).

## Edge Cases

- **User's Gmail has 100,000+ messages:** Initial sync only goes back 30 days by default; older messages not retroactively imported
- **User changes Gmail password:** OAuth refresh still works; IMAP fails next sync → status=error, user prompted to reconnect with new app password
- **User revokes app password:** Detected on next sync attempt, status=error
- **IMAP rate limiting from Google:** Backoff: 1min → 5min → 15min → 1hr; alert user if persistent
- **Large attachment in email:** Don't download by default; store reference + fetch on demand
- **Encrypted email (S/MIME):** Skip body parsing, just create activity with sender metadata
- **Email with unicode/emoji in subject:** Properly decoded; no display issues
- **Multiple integrations for same email:** Block — one integration per email per workspace
- **Workspace has IMAP + OAuth for same email:** Block — pick one method per email

## Testing Steps

### Test 1: Successful IMAP Connect
1. Generate Gmail app password (real account)
2. POST /api/integrations/gmail-imap/test with credentials
3. Verify: success response
4. POST /api/integrations/gmail-imap/connect
5. Verify: integration created with status='connected'
6. Verify: credentials encrypted in DB (try to read raw - should be blob)
7. Wait for initial sync to complete
8. Verify: emails appear in inbox within 5 min

### Test 2: IMAP Auth Failure
1. POST /api/integrations/gmail-imap/test with wrong password
2. Verify: error response with code='auth_failed'
3. POST /api/integrations/gmail-imap/test with no 2FA on account
4. Verify: error with code='2fa_not_enabled'

### Test 3: OAuth Capacity Cap
1. Mock 100 OAuth users connected in DB
2. New user visits /settings/integrations
3. Verify: OAuth card not shown OR shown as "At capacity"
4. Disconnect one user, retry
5. Verify: OAuth card now available

### Test 4: Reply Sends via SMTP
1. Connect Gmail IMAP
2. Receive test email
3. Open in inbox, click Reply, type message, Send
4. Verify: SMTP send succeeds
5. Verify: appears in Gmail Sent folder of user's Gmail
6. Verify: thread headers correct (In-Reply-To, References)

### Test 5: Reconnection After Auth Expiry
1. Connected IMAP integration
2. Revoke app password in Google account
3. Wait for next sync attempt
4. Verify: status='error', error message specific
5. Verify: email alert sent to user
6. User generates new app password, clicks "Reconnect"
7. Goes through setup again
8. Verify: status='connected', sync resumes

### Test 6: Multi-Account Sync
1. Connect Gmail account A and account B
2. Both sync in parallel
3. Verify: no cross-contamination (account A emails don't appear under account B)
4. Verify: inbox shows aggregated view

### Test 7: HTML Email Sanitization
1. Receive email with `<script>` tag in body
2. Verify: script stripped before display
3. Verify: rendered HTML safe (no XSS vulnerability)

## Performance Targets

- IMAP connection test: <3s
- OAuth round-trip: <5s (excluding user interaction with Google)
- Sync 50 new emails: <30s
- AI classification of 1 email: <2s (Haiku)
- Reply send via SMTP: <3s

## Out of Scope (v2+)

- IMAP IDLE for real-time push (v2 — polling sufficient for v1)
- Gmail Pub/Sub push notifications (v2)
- Microsoft Outlook OAuth (v1.5)
- Generic IMAP for any provider (v1.5)
- Filter rules (only sync specific senders/labels) (v2)
- Read receipts (v2)
- Send-as alias support (v2)
- Schedule send / delay send (v2)
- Snooze emails (v2)
- Cancel send (v2)
- BCC/CC support in reply UI (v1.5)
- Rich text formatting in reply (v1.5)

## Notes

- **Why IMAP+App Password as primary:** CASA audit for Google OAuth verification costs $10K-75K + 3-6 months. Defer to v3+. IMAP path has zero verification requirement and scales infinitely.
- **2FA prerequisite:** Users without 2FA can't generate app passwords. Onboarding must check + guide.
- **imapflow library:** Use `imapflow` npm package; battle-tested, supports modern auth flows
- **Connection pooling:** Lambda is stateless; open new IMAP connection per sync cycle (acceptable overhead at 1-minute cadence)
- **Cost watch:** Each sync cycle costs minimal Lambda invocations + Haiku classification. At 1000 active integrations × 1-min poll × 5 emails/cycle, ~$50/mo in AI costs
- **Webhook from Google (V2):** Gmail Pub/Sub push notifications can eliminate polling once OAuth path scales beyond 100 users
- **Workspace-level vs user-level:** Each user connects own Gmail; not shared across workspace members
- **Trust signal:** Display "We encrypt credentials with AWS KMS and never share with third parties" near setup
