# Screen 11: Onboarding Flow

**Route:** `/onboarding`
**Auth required:** Yes (post-signup only)
**Reference in app-structure.md:** Section 4 — First-Time User Onboarding
**Type:** App (first-time user flow)

## Purpose

Deliver value within 60-120 seconds of signup. Get the user's email connected and pipeline auto-built before they leave the page. The single most important conversion moment.

## Layout

Multi-step wizard. Each step is a full-screen view with progress indicator.

```
┌──────────────────────────────────────────────┐
│  [Logo]                  Step 3 of 6         │
│  ─────●●●○○○─────                            │
├──────────────────────────────────────────────┤
│                                              │
│           [STEP-SPECIFIC CONTENT]            │
│                                              │
│           [Primary CTA]                      │
│           [Skip / Back link]                 │
│                                              │
└──────────────────────────────────────────────┘
```

## Steps

### Step 1: Welcome

**Components:**
- H1: "Welcome, [first name]!"
- Subhead: "Let's get your pipeline auto-built in under a minute."
- Visual: friendly illustration or short looping demo
- Primary CTA: "Let's start"
- Secondary: "Skip and explore on my own" (small, less prominent)

**Behavior:**
- Single click → moves to Step 2
- Skip option → lands on empty dashboard with prompt to connect email later

### Step 2: Email Connection Choice

**Components:**
- H1: "Connect your email"
- Subhead: "We'll auto-build your pipeline from your existing conversations."
- Two side-by-side cards:

**Card A: "Gmail via App Password (Recommended)"**
- Description: "Works for everyone. Takes 2 minutes to set up."
- Pros: ✓ No verification warnings, ✓ Unlimited scale, ✓ Reliable
- CTA: "Use App Password"

**Card B: "Gmail via OAuth"**
- Description: "Faster setup but shows an 'unverified app' warning."
- Caveats: ⚠ Limited to 100 users pre-verification, ⚠ Click 'Advanced' to continue
- CTA: "Use OAuth"

**Other Email Providers (smaller link):**
- "Using Outlook, iCloud, or another provider? Connect via IMAP →" (expands to provider-specific instructions)

**Behavior:**
- Click Card A → Step 3a (App Password walkthrough)
- Click Card B → Step 3b (OAuth flow)
- "Other providers" link → Step 3c (Generic IMAP)

### Step 3a: App Password Setup Walkthrough

**Components:**
- H1: "Set up Gmail App Password"
- Sub-steps with screenshots:
  1. "Enable 2-Step Verification (if not already)" + screenshot + link to myaccount.google.com/security
  2. "Generate an App Password" + screenshot + link to myaccount.google.com/apppasswords
  3. "Copy the 16-character password"
- Form on this page:
  - Email input
  - App Password input (paste field)
  - "Test Connection" button
- Live validation: tests IMAP connection on submit
- Primary CTA: "Continue" (enabled after successful test)

**Behavior:**
- Test connection: POST /api/integrations/gmail/imap/test → returns success or specific error
- On success: store encrypted credentials, advance to Step 4
- On error: show specific error message ("Invalid app password — make sure 2FA is enabled and you copied the full 16-char password")

### Step 3b: OAuth Flow

**Components:**
- H1: "Connect Gmail via OAuth"
- Warning about unverified app: "You'll see 'Google hasn't verified this app' — click 'Advanced' then 'Continue to [Product]'"
- Visual: screenshot showing exactly what user will see
- Primary CTA: "Continue with Google" → triggers OAuth flow

**Behavior:**
- OAuth redirect to Google
- On return: validate scopes granted, store tokens, advance to Step 4
- If user denies: return with error, offer Step 3a path as fallback

### Step 3c: Other Provider IMAP

**Components:**
- Provider dropdown (Outlook, iCloud, Fastmail, Custom)
- Auto-populates IMAP/SMTP server fields based on selection
- Email input, password (or app password) input
- "Test Connection" button
- Primary CTA: "Continue"

### Step 4: Calendar Connection (Optional)

**Components:**
- H1: "Connect Google Calendar"
- Subhead: "Recommended — we'll auto-detect sales meetings and link them to deals."
- Primary CTA: "Connect Calendar" → standard Google OAuth (non-sensitive scope)
- Secondary: "Skip for now" (small)

**Behavior:**
- OAuth for Calendar (separate from Gmail, uses non-restricted scope, no warning)
- On success: proceed to Step 5
- On skip: proceed to Step 5

### Step 5: Initial Sync (Progress Screen)

**Components:**
- H1: "Building your pipeline..."
- Animated progress visual
- Live status updates (WebSocket-powered):
  - "Reading your last 30 days of email... (142 messages)"
  - "Analyzing conversations with AI..."
  - "Found 8 potential sales deals"
  - "Detecting customer contacts..."
  - "Almost done..."
- Estimated time remaining: "About 45 seconds left"

**Behavior:**
- Triggered immediately on entry to step
- Backend: fetch last 30 days of emails, AI classifies (Haiku), creates deals, contacts, activity records
- WebSocket pushes progress updates to client
- On completion: auto-advance to Step 6

**Edge cases:**
- Sync takes > 2 min: show "Taking longer than expected — keep waiting or let it finish in background"
- Sync fails: show specific error + "Try again" or "Skip and explore"

### Step 6: Review Detected Deals

**Components:**
- H1: "Here's what we found"
- Sub: "Review these — we'll learn from your corrections."
- List of 5-8 detected deals:
  - Each: company name, contact name, AI confidence level, sample of detected message
  - For each: "Looks right ✓" / "Not a deal ✗" buttons
- "Done — Take me to my dashboard" CTA (primary)
- Optional: "Add a deal we missed" link

**Behavior:**
- Mark correctness — feeds into AI for refined classification (V2: per-user classifier tuning)
- "Not a deal" → removes from pipeline, ignored in future classification
- Done → redirect to /app (dashboard) with onboarded_at timestamp set

## API Endpoints

- `POST /api/integrations/gmail/imap/test` — test connection
- `POST /api/integrations/gmail/imap/save` — save credentials (encrypted via KMS)
- `GET /api/auth/google/oauth` — initiate OAuth
- `GET /api/auth/google/callback` — OAuth callback
- `POST /api/integrations/calendar/connect` — Calendar OAuth save
- `POST /api/onboarding/start-sync` — trigger initial sync job
- `WS /api/ws/sync-progress` — real-time sync updates via WebSocket
- `POST /api/onboarding/feedback` — { dealId, correct: bool } feedback on detected deals
- `POST /api/onboarding/complete` — mark user as onboarded

## State Management

- Current step number
- Form state per step
- Connection test results
- Sync progress (WebSocket subscription)
- Detected deals list with user feedback

## Mobile / PWA Adaptations

- Each step is full-screen
- Larger touch targets
- App password setup may be cumbersome on mobile — recommend desktop for this step (banner)

## Loading / Empty / Error States

- Each step has its own loading state
- Connection failures: specific error messages
- Sync timeout: graceful recovery option
- Skip available at most steps (except connecting email — required to use product)

## Notes

- Mark onboarded_at when Step 6 completes
- Users who skip onboarding can return via `/onboarding` URL or empty-state CTA on dashboard
- A/B test: skip Step 4 (Calendar) vs require it
- Track drop-off rate per step in analytics
- Target completion rate: 70%+ reach Step 6
- IMAP path drop-off may be 20-30% higher than OAuth — acceptable tradeoff for unlimited scale
- Email user welcome email after Step 1 (don't wait for full completion)
