# Feature: Onboarding Flow

**Category:** Activation / Foundation
**Tier availability:** All tiers
**Status:** v1
**Build sprint:** Sprint 1 (shell) → Sprint 2 (complete with sync)
**Related screens:** Screen 07 (Onboarding)
**Dependencies:** Authentication, Gmail Integration, Calendar Integration, Auto-Built Pipeline, WebSocket infrastructure

---

## Overview

6-step wizard that gets a new user from signup to a populated pipeline within 60-120 seconds. The single most important conversion moment in the product. Connect email → initial sync → review detected deals → done.

## Goals

- **Business:** 70%+ of signed-up users complete onboarding; activated users (with synced email) have 5x higher conversion to paid
- **User:** See real value (their actual pipeline) in <2 minutes; never confused about what to do next
- **Differentiation:** Most CRMs require hours of data entry; this auto-builds the pipeline from existing emails

## User Stories

- As a new user, I want to skip data entry and have my pipeline auto-built from my existing emails
- As a privacy-conscious user, I want to understand exactly what data is accessed and how it's used
- As a non-technical user, I want clear step-by-step instructions for tricky parts (App Password)
- As a busy user, I want to skip and come back later if needed

## Detailed Behavior

### Step 1: Welcome
- Friendly greeting with first name
- 1-sentence value pitch
- Primary CTA: "Let's start"
- Skip option (small): lands on empty dashboard with prompt to connect later

### Step 2: Email Connection Choice
Two cards side-by-side:
- **App Password (Recommended):** No verification warning, unlimited scale
- **Gmail OAuth:** Faster but shows "unverified app" warning (100-user cap)
Plus a "Using other providers?" link for IMAP path (v1.5)

### Step 3a: App Password Walkthrough
Three sub-steps with screenshots:
1. Enable 2FA on Google account (link out)
2. Generate App Password at apppasswords.google.com (link out)
3. Paste into form: email + 16-char password
- "Test Connection" button runs IMAP connection test before save
- On success: store encrypted credentials, advance

### Step 3b: OAuth Flow
- Pre-flow modal warns about unverified app message
- Standard Google OAuth redirect with required scopes
- On return: validate scopes granted, store tokens, advance

### Step 4: Calendar Connection (Optional)
- Google Calendar OAuth (non-sensitive scope, no warning)
- Skip option prominent
- Recommended for sales meeting detection

### Step 5: Initial Sync (Progress Screen)
- Triggered automatically on entry
- Backend fetches last 30 days of email
- AI (Haiku) classifies messages
- Creates Deal, Contact, Activity records
- Live progress via WebSocket: "Reading emails... Found 8 deals... Almost done..."
- Expected duration: 30-90 seconds for typical inbox

### Step 6: Review Detected Deals
- List of 5-8 detected deals with AI confidence
- For each: "Looks right ✓" / "Not a deal ✗"
- User feedback used for refinement (also v2 per-user classifier)
- "Done" → redirects to /app with `onboarded_at` timestamp set

## Acceptance Criteria

### Flow Mechanics
- [ ] Progress indicator visible on every step (e.g., "Step 3 of 6")
- [ ] Back button works on all steps except sync (Step 5)
- [ ] Forward locked until current step is valid
- [ ] State persists if user reloads (don't lose progress)
- [ ] Skip option clearly marked at minimum on Steps 1, 4
- [ ] Mobile-responsive on all steps

### Step 1
- [ ] Greeting uses user's first name from signup
- [ ] "Let's start" CTA leads to Step 2
- [ ] Skip leads to empty dashboard with "Connect email" prompt

### Step 2
- [ ] Two cards rendered clearly with pros/cons of each
- [ ] OAuth card shows current capacity (e.g., "73/100 users")
- [ ] OAuth card hidden if at capacity AND user not already using OAuth
- [ ] Click card → relevant Step 3 sub-flow

### Step 3a (App Password)
- [ ] Screenshots embedded inline showing Google setup pages
- [ ] External links open in new tab
- [ ] "Test Connection" button validates IMAP before allowing save
- [ ] Failed test: specific error message ("2FA not enabled" / "Wrong password" / "IMAP disabled")
- [ ] Credentials encrypted with AWS KMS before storing in DynamoDB
- [ ] Email + app password never logged or returned in API responses post-save

### Step 3b (OAuth)
- [ ] Pre-flow modal explains unverified app warning with screenshot
- [ ] Scopes requested: `gmail.modify` + `gmail.readonly` (or as configured)
- [ ] Denied scopes → return with error + fallback to App Password
- [ ] Tokens stored encrypted, refresh token used for ongoing access

### Step 4 (Calendar)
- [ ] OAuth uses non-sensitive `calendar.readonly` scope
- [ ] Skip clearly available
- [ ] On connect: list user's calendars retrieved
- [ ] Primary calendar selected by default for sync

### Step 5 (Initial Sync)
- [ ] Sync starts automatically on entry (no button click needed)
- [ ] WebSocket connection established for progress
- [ ] Progress text updates at least every 3 seconds
- [ ] Progress shows: emails read count, deals found count, current phase
- [ ] Estimated time remaining displayed
- [ ] Sync covers last 30 days by default
- [ ] AI classification uses Haiku 4.5 (cost optimization)
- [ ] Sync failure: graceful error + "Try again" or "Skip"
- [ ] Sync timeout (>5 min): show "Continuing in background" + advance
- [ ] On success: advance to Step 6 with deals list

### Step 6 (Review Deals)
- [ ] 5-8 detected deals shown with company, contact, sample message
- [ ] Each deal has "✓ Looks right" / "✗ Not a deal" buttons
- [ ] Feedback recorded in DB for future classifier improvement
- [ ] "Not a deal" removes from pipeline
- [ ] "Done" sets `user.onboardedAt` timestamp
- [ ] "Done" redirects to /app dashboard
- [ ] Welcome email sent in background

### Resume Flow
- [ ] If user logs out mid-onboarding, can return to same step
- [ ] If user reaches /app without `onboardedAt` set, show "Complete onboarding" prompt
- [ ] Onboarding URL `/onboarding` works for incomplete users; redirects to /app if complete

## API Contracts

```
POST /api/integrations/gmail-imap/test
Request:  { email, appPassword }
Response: { success: true, messagesFound: number } | { success: false, error: string }

POST /api/integrations/gmail-imap/connect
Request:  { email, appPassword }
Response: { connected: true, integrationId }
(Stores credentials encrypted via KMS)

GET /api/auth/google/oauth?scope=gmail
Response: 302 → Google OAuth

GET /api/auth/google/callback
Response: 302 → /onboarding step 4

POST /api/integrations/calendar/connect
Response: { connected: true, calendars: [{id, name, primary}] }

POST /api/onboarding/start-sync
Response: { syncJobId }
Triggers EventBridge job for backend sync

WS /api/ws/sync-progress
Subscribed automatically with auth
Messages: { type: 'progress', phase, emailsRead, dealsFound, percent, estimatedRemaining }
         { type: 'complete', dealCount, contactCount }
         { type: 'error', message }

POST /api/onboarding/feedback
Request:  { dealId, isDeal: boolean }
Response: { success: true }
(Records user feedback for classifier)

POST /api/onboarding/complete
Response: { onboardedAt: timestamp }
Sets user.onboardedAt
```

## Data Model

```
User (additions to base from Feature 01)
Attributes:
  - onboardedAt (timestamp, null until Step 6 completes)
  - onboardingStep (string, last completed step — for resume)

Integration
PK: WORKSPACE#[id]
SK: INTEGRATION#[type]#[userId]
Attributes:
  - type: 'gmail_imap' | 'gmail_oauth' | 'calendar' | 'slack'
  - status: 'connected' | 'error' | 'disconnected'
  - credentials: { encryptedBlob, kmsKeyId }
  - config: {}
  - connectedAt
  - lastSyncAt
  - errorMessage

SyncJob
PK: WORKSPACE#[id]
SK: SYNCJOB#[timestamp]#[jobId]
Attributes:
  - status: 'pending' | 'running' | 'complete' | 'failed'
  - phase: 'fetching' | 'classifying' | 'creating_entities' | 'done'
  - emailsRead, dealsFound, contactsFound
  - startedAt, completedAt
  - error
TTL: 7 days after completion
```

## AI Prompts

### Initial Sync Classifier (Haiku 4.5)

```
System: You classify emails as sales-related or not. Sales emails are those involving:
- Prospect inquiries, lead conversations
- Deal negotiations, proposals, pricing discussions
- Sales meeting scheduling
- Customer questions during purchase consideration
NOT sales: receipts, newsletters, internal team emails, support, billing notifications

Output JSON only: { "isSales": bool, "confidence": 0-1, "category": "lead" | "negotiation" | "scheduling" | "other" }

User: 
From: {sender}
Subject: {subject}
Body: {body_truncated_2000_chars}

Model: Haiku 4.5
Max tokens: 100
Prompt caching: yes (system prompt cached)
Estimated cost: $0.0003 per email (with caching)
Typical 30-day inbox: 500-2000 emails → $0.15-0.60 per user onboarding
```

### Deal Detection (Haiku 4.5)

```
System: You extract deal info from a sales email thread.
Given a sequence of messages, identify:
- Company/organization being sold to
- Primary contact (name, email)
- Estimated deal stage (New / Qualified / Proposal / Negotiation)
- Estimated value if mentioned
- Brief deal summary (1 sentence)

Output JSON only.

User: 
Thread messages: {messages_json}

Model: Haiku 4.5
Max tokens: 300
```

## Edge Cases

- **User has empty inbox / no sales emails:** Step 5 completes quickly with 0 deals; Step 6 shows "No deals detected yet — they'll appear as conversations happen" + Done button
- **User has 10,000+ emails:** Limit initial sync to last 30 days (configurable later); sync may take 2-5 min
- **Sync fails mid-way:** Save partial progress, allow retry from where it left off
- **User closes browser during sync:** Backend continues sync; user returns to Step 6 when complete (or sees incomplete onboarding banner if still running)
- **Google revokes OAuth permission later:** Integration status → 'error', user sees banner to reconnect
- **App password is wrong:** Specific error from IMAP server bubbled up to user
- **2FA not enabled in Google account:** App password creation page is hidden — user gets stuck. Show clear instructions before user clicks through.
- **User skips onboarding entirely:** Dashboard shows persistent "Get your pipeline auto-built" CTA until clicked

## Testing Steps

### Test 1: Happy Path (App Password)
1. Sign up new account
2. Verify redirect to /onboarding Step 1
3. Click "Let's start" → Step 2
4. Click App Password card → Step 3a
5. Enter test Gmail + app password, click "Test Connection"
6. Verify: success, "Continue" enabled
7. Click Continue → Step 4
8. Click "Connect Calendar" → OAuth, return → Step 5
9. Verify: sync starts, WebSocket progress updates visible
10. Wait for sync to complete → Step 6
11. Verify: 5-8 detected deals shown
12. Click "Done"
13. Verify: redirected to /app, dashboard shows synced deals, `onboardedAt` set

### Test 2: Skip Onboarding
1. Sign up new account
2. At Step 1, click "Skip"
3. Verify: lands on /app empty dashboard
4. Verify: "Complete onboarding" prompt visible
5. Click prompt → returns to /onboarding Step 2

### Test 3: Connection Failure Recovery
1. Reach Step 3a with App Password card
2. Enter wrong app password, click "Test Connection"
3. Verify: specific error message, "Continue" disabled
4. Enter correct app password
5. Verify: success, can proceed

### Test 4: Sync Resume After Logout
1. Reach Step 5 (sync running)
2. Logout mid-sync
3. Verify: backend sync continues
4. Login again
5. Verify: returns to onboarding at appropriate step (Step 5 if still running, Step 6 if done)

### Test 5: Empty Inbox Edge Case
1. Sign up with Gmail that has no sales emails
2. Complete Steps 1-5
3. Verify: Step 6 shows "No deals detected yet" + Done button
4. Click Done → /app empty state with helpful guidance

### Test 6: Calendar Skip
1. At Step 4, click "Skip"
2. Verify: advances to Step 5 without Calendar OAuth
3. Verify: in /settings/integrations, Calendar shows "Not Connected"

### Test 7: Mobile Setup Friction
1. Open onboarding on mobile
2. Try Step 3a (App Password)
3. Verify: instructions readable, but recommendation banner appears: "Easier to set up on desktop"

## Performance Targets

- Step transitions: <300ms
- IMAP connection test: <3s
- OAuth flow round-trip: <5s
- Initial sync of 500 emails: <60s
- Initial sync of 2000 emails: <3 min
- WebSocket progress update latency: <500ms

## Out of Scope (v2+)

- Microsoft Outlook OAuth (v1.5)
- Generic IMAP for any provider (v1.5)
- Bulk import from existing CRM (v2)
- Interactive product tour after onboarding (v1.5)
- Onboarding completion checklist persistent in app (v2)
- Industry-specific onboarding paths (v2)
- "Invite teammate" step in onboarding (v2)

## Notes

- **The 60-second target is sacred.** Time-to-first-value is the single biggest activation lever. Cut anything that delays it.
- **Privacy framing:** Be explicit about what's accessed ("we read your sent + inbox emails to build your pipeline") and what's not ("we don't store full email bodies; only metadata + AI-extracted entities").
- **Sync prioritization:** Process sent items first (more likely to be deal-related), then inbox.
- **Cost watch:** ~$0.50 average for 30-day classification per new user. At scale, monitor + cap.
- **Test on real Gmail inboxes early.** Synthetic data doesn't reveal classification quality issues.
- **A/B test:** "Skip" button presence in Step 4 — does removing it hurt conversion or help activation?
- **Future enhancement:** Per-user classifier tuning based on Step 6 feedback (V2 ML pipeline)
