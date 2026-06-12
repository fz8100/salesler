# Salesler Chrome Extension — Implementation Specification

**Document version:** 1.0
**Last updated:** June 2026
**Status:** Replaces previous Chrome extension scope (background scraping → user-initiated thread sync)

---

## Why This Document Exists

The original Chrome extension scope assumed automatic background scraping of LinkedIn and X DMs. After research into LinkedIn's 2026 enforcement actions (40% account bans on non-compliant tools in Q1 2026, HeyReach company page removal, Proxycurl shutdown), this approach is no longer safe. This document defines the replacement: **user-initiated, per-thread synchronization** that is compliant with platform Terms of Service and minimizes ban risk for Salesler users.

This document also specifies:
- How LinkedIn DM capture works (revised scope)
- How X (Twitter) DM capture works (revised scope)
- How captured conversations appear in the Salesler UI (channels-based)
- How threaded conversations are retrieved and displayed
- How drafts and proposals integrate across channels

---

## 1. Architecture Overview

### 1.1 Core Principle

The extension is a **passive overlay** that activates only when the user is viewing specific URLs on LinkedIn or X. It captures only what the user explicitly chooses to capture. It does not run background polling, does not extract session cookies, does not perform bulk actions, and does not send automated messages.

### 1.2 Components

1. **Content script** — injected into LinkedIn and X message pages
2. **Background service worker** (Manifest v3) — handles API communication to Salesler backend
3. **UI overlay** — buttons and indicators injected into the host page
4. **Storage layer** — chrome.storage.local for tracking which threads are synced
5. **Backend integration** — REST API calls to Salesler for creating/updating conversations

### 1.3 Manifest v3 Requirements

The extension must use Manifest v3 (Chrome's current standard, required for Chrome Web Store).

Required permissions in `manifest.json`:
- `storage` — for tracking synced threads locally
- `activeTab` — for accessing current tab content
- `scripting` — for content script injection

Host permissions:
- `https://www.linkedin.com/*`
- `https://x.com/*`
- `https://twitter.com/*` (legacy domain redirects)
- `https://app.salesler.com/*` (for API calls)
- `https://api.salesler.com/*` (for backend API)

Content scripts run on:
- `https://www.linkedin.com/messaging/*`
- `https://www.linkedin.com/in/*` (for profile enrichment)
- `https://x.com/messages/*`
- `https://twitter.com/messages/*`

### 1.4 What the Extension Does NOT Do

These are explicit non-goals (to ensure ToS compliance):

- ❌ Background polling of LinkedIn/X without user action
- ❌ Extracting session cookies for server-side use
- ❌ Bulk scraping of contact lists or profile databases
- ❌ Automated connection requests
- ❌ Automated message sending (InMail, DM, etc.)
- ❌ Reading messages user hasn't opened
- ❌ Accessing data outside the currently viewed conversation
- ❌ Sending data to any server other than Salesler's backend

---

## 2. LinkedIn DM Capture

### 2.1 Activation

Extension activates when user navigates to:
```
https://www.linkedin.com/messaging/thread/[thread-id]/
```

When this URL pattern matches:
1. Content script loads
2. Checks if Salesler user is authenticated (via stored JWT in chrome.storage)
3. If authenticated, injects "Sync with Salesler" button into LinkedIn's conversation header
4. If not authenticated, shows "Sign in to Salesler" prompt

### 2.2 UI Injection Points

**Conversation header button:**
- Inject button next to LinkedIn's native conversation actions (mute, archive, etc.)
- Button text: "Sync with Salesler" or "Synced ✓" (if already synced)
- Position: top-right of message thread, alongside LinkedIn's controls
- Size and styling: matches LinkedIn's UI conventions (not garish)

**Thread state indicator:**
- Small badge showing sync status: "Tracking" / "Last synced X min ago" / "Not synced"
- Persistent visibility while user is in the thread

### 2.3 Capture Flow

When user clicks "Sync with Salesler":

**Step 1: Read visible thread data from DOM**
- Thread participant name (from conversation header)
- Participant profile URL (anchor element href)
- Participant profile photo URL (img src)
- Each visible message:
  - Message text (text content of message element)
  - Sender (user or contact, determined by alignment/styling)
  - Timestamp (parsed from LinkedIn's relative time labels)
  - Whether it's a reply, has attachments, etc.

**Step 2: Send to Salesler backend**
POST to `https://api.salesler.com/v1/channels/linkedin/sync-thread`

Request body:
```json
{
  "platform": "linkedin",
  "thread_external_id": "[hashed LinkedIn thread ID]",
  "contact": {
    "name": "John Smith",
    "profile_url": "https://www.linkedin.com/in/johnsmith/",
    "profile_photo_url": "https://media.licdn.com/...",
    "headline": "VP Sales at Acme Corp"
  },
  "messages": [
    {
      "external_id": "[hashed LinkedIn message ID]",
      "sender": "contact" | "user",
      "text": "Hey, following up on...",
      "timestamp": "2026-06-09T14:32:00Z",
      "has_attachments": false
    }
  ],
  "sync_started_at": "2026-06-09T14:35:00Z"
}
```

**Step 3: Backend creates/updates entities**
- Find or create Contact (matching by `profile_url`)
- Find or create Conversation (matching by `thread_external_id` + user_id)
- Create Activity entries for each new message
- Set conversation.is_tracked = true
- Return conversation_id and any deal linkages

**Step 4: Show success state**
- Button changes to "Synced ✓"
- Toast notification: "X messages synced to Salesler"
- Optional: prompt user "Link this conversation to a deal?"

### 2.4 Ongoing Sync (After Initial Capture)

After a thread is marked as tracked:

When user re-opens the same thread:
1. Content script detects this thread is in synced state (via chrome.storage)
2. Reads currently visible messages from DOM
3. Compares against last known message timestamp
4. Sends only new messages to backend (incremental sync)
5. Updates the "Last synced" indicator

**Important:** No background sync. Only when user actively views the thread.

### 2.5 What Can Be Read From LinkedIn DOM

**Available in conversation view:**
- Thread participant name and profile URL
- Profile photo
- Each loaded message (text, timestamp, sender)
- Attachment filenames (not content)
- Read receipts (sometimes)
- "Online" status (sometimes)

**Not directly available (require profile visit):**
- Current company
- Job title beyond headline
- Email address (only if shared in messages)
- Phone number (only if shared)
- Location
- Mutual connections

### 2.6 Long Threads with Many Messages

When a thread has hundreds of messages, LinkedIn lazy-loads older messages as user scrolls up.

**Approach:**
- Extension captures only messages currently loaded in DOM
- Does NOT auto-scroll to load all messages (looks automated)
- Shows in Salesler: "X messages synced. Older messages available on LinkedIn."
- User can manually scroll up in LinkedIn to load more, then click "Re-sync" to capture them

**Edge case:** If user has scrolled up significantly, the visible messages may not include the most recent. Handle by:
- Detecting scroll position
- Showing prompt: "Scroll to bottom and click Sync for complete capture"
- Or: capture what's visible and note "partial sync"

### 2.7 Group Conversations (DEFER TO v1.5)

LinkedIn supports multi-participant DMs.

**v1 behavior:**
- Detect if thread has more than 2 participants
- Disable "Sync with Salesler" button
- Show message: "Group conversations are not yet supported. Save individual contacts manually."

**v1.5 implementation:**
- Treat group as a single conversation with multiple contacts
- Create contact entries for each participant
- Link all to same conversation entity

---

## 3. X (Twitter) DM Capture

### 3.1 Activation

Extension activates when user navigates to:
```
https://x.com/messages/[thread-id]
```

Also handle legacy:
```
https://twitter.com/messages/[thread-id]
```

### 3.2 UI Injection Points

**Conversation header button:**
- Inject "Sync with Salesler" button in X's message header area
- Position: next to X's existing controls (info button, etc.)
- Maintains X's design language

### 3.3 Capture Flow

Same flow as LinkedIn, with these differences:

**Available from X DOM:**
- Display name
- @handle (Twitter username)
- Profile photo URL
- Bio (if visible in conversation header)
- Each message (text, timestamp, sender)
- Media attachments (links to images/GIFs)
- Tweet shares (embedded tweet URLs)

**Request body for X sync:**
```json
{
  "platform": "twitter",
  "thread_external_id": "[hashed Twitter thread ID]",
  "contact": {
    "name": "Sarah Johnson",
    "handle": "sarahbuilds",
    "profile_url": "https://x.com/sarahbuilds",
    "profile_photo_url": "https://pbs.twimg.com/...",
    "bio": "Building B2B SaaS | Founder of XYZ"
  },
  "messages": [...]
}
```

### 3.4 X-specific Considerations

**Tweet shares in DMs:**
- When users share tweets in DMs, capture the tweet URL
- Don't try to fetch tweet content (would be additional API call/scraping)
- Show in Salesler as: "Shared tweet: [URL]"

**Media:**
- Capture media URLs but don't download
- Show as: "Image attached" or "GIF attached"
- Link to original X view for media

**Replies to threads:**
- X DMs can include "Reply" indicators
- Capture this metadata when present

---

## 4. Profile Enrichment (Manual, User-Initiated)

### 4.1 When Profile Enrichment Happens

After a conversation is synced, Salesler creates a basic Contact with limited info (name, profile URL, headline if visible). For more details, user must explicitly enrich.

**Trigger points:**
1. User clicks "Enrich from LinkedIn" button on Contact page in Salesler
2. Or: User navigates to a LinkedIn profile while extension is installed

### 4.2 Enrichment Flow

**Option A: Salesler-initiated**
1. User on Contact page in Salesler
2. Clicks "Enrich from LinkedIn"
3. Salesler opens new tab to the contact's LinkedIn profile URL
4. Extension detects profile page load
5. Shows overlay button: "Sync profile to Salesler"
6. User clicks
7. Extension reads profile DOM
8. Sends data to backend

**Option B: User-initiated from LinkedIn**
1. User is browsing LinkedIn naturally
2. Lands on someone's profile
3. Extension shows "Save to Salesler" button in profile header
4. User clicks
5. Extension captures profile data
6. Backend creates contact (if new) or updates existing

### 4.3 What to Capture from LinkedIn Profile

**Available from profile page DOM:**
- Full name
- Current headline
- Current company name
- Current job title
- Profile photo
- Banner image URL
- Location
- Number of connections (approximate)
- About/summary section
- Experience entries (top 3-5 most recent)
- Education entries
- Mutual connections (if shown)
- Open to work / Open to ideas badges

**Don't capture:**
- Email/phone (unless explicitly shown by profile owner)
- Full experience history (just current + recent)
- Endorsements
- Activity feed
- Other people's data visible on the profile

### 4.4 What to Capture from X Profile

**Available from X profile page:**
- Display name
- @handle
- Bio
- Profile photo
- Banner image
- Location (if shown)
- Website URL (if shown)
- Joined date
- Follower count (approximate ranges only)

### 4.5 Edge Cases for Profile Enrichment

- **Profile not found / 404:** Show error, don't update contact
- **Profile is private:** Capture only what's publicly visible
- **User redirected to LinkedIn home (not logged in):** Show "Please log into LinkedIn first"
- **Profile changed since last enrichment:** Update with latest, log change in audit trail
- **Multiple LinkedIn URLs for same person:** Allow contact to have multiple linkedin_urls

---

## 5. Channels-Based UI Integration

### 5.1 Sidebar Rename: Mailbox → Channels

Replace "Mailbox" navigation item with "Channels" throughout the app:
- Sidebar label: "Channels" (with appropriate icon — suggest inbox-with-multiple icon)
- URL: `/channels` (replacing `/mailbox` or `/inbox`)
- Settings: "Channel Integrations" (replacing "Mail Integrations")
- Onboarding: "Connect Your Channels"

### 5.2 Top Header Tabs Within Channels View

When user navigates to `/channels`, top header shows:

```
[All]  [Gmail]  [Slack]  [Twitter]  [LinkedIn]
```

**Tab specifications:**
- Order: All / Gmail / Slack / Twitter / LinkedIn (by usage volume for typical user)
- Active tab: emerald accent underline, bold text
- Inactive tabs: gray text, no underline
- Counter badges: number of conversations with unread messages per channel
- Format: "Gmail (12)" not "Gmail · 12 unread"

**Tab routing:**
- `/channels` — All view (default)
- `/channels/gmail` — Gmail only
- `/channels/slack` — Slack only
- `/channels/twitter` — Twitter only
- `/channels/linkedin` — LinkedIn only

URL-driven so users can bookmark/share specific channel views.

### 5.3 Conversation List (Sidebar Within /channels Page)

Each conversation row displays:
- **Channel icon** (Gmail/Slack/X/LinkedIn logo) — small, top-left of row
- **Contact name** — primary text, bold
- **Last message preview** — secondary text, truncated to 1 line
- **Timestamp** — right-aligned, relative ("2h ago", "Yesterday", "Jun 7")
- **Unread indicator** — emerald dot if unread
- **Deal indicator** — small "↗ Deal name" if linked to a deal

**Sort order:**
- Default: most recent message activity (across all channels in All view)
- When filtered by channel: same sort within that channel
- Optional sort options (later): unread first, by contact name, by deal status

### 5.4 Channel-Specific Conversation View (Main Content)

When user selects a conversation, the right panel shows:

**Common elements (all channels):**
- Contact name + photo at top
- Channel badge (e.g., "LinkedIn DM" in colored pill)
- "Open original on [Platform]" deep link (top-right)
- Last sync timestamp ("Last synced 2 min ago")
- Linked deal indicator (or "Link to deal" CTA)
- Message thread display
- Reply composer at bottom

**Channel-specific differences:**

**Gmail conversation view:**
- Subject line displayed prominently above messages
- Email-style threading (collapsed quoted text, "show trimmed content")
- Full HTML rendering (sanitized)
- Attachments shown as inline cards
- Reply composer: native send via SMTP
- Reply / Reply-all / Forward buttons
- Subject editable when starting new email

**Slack conversation view:**
- Channel/DM context shown ("#sales-deals" or "@johnsmith")
- @mentions highlighted
- Threaded reply support (Slack threads)
- Markdown rendering
- Reply composer: posts via Slack API
- "Open in Slack" deep link

**Twitter conversation view:**
- @handle and profile photo prominent
- Embedded tweets when shared
- Media (images/GIFs) inline with click-to-expand
- Character count for replies
- Reply composer: **copy-to-clipboard only** (cannot send via API safely)
- Big "Open in X" button to complete reply

**LinkedIn conversation view:**
- Profile photo and headline shown
- Embedded LinkedIn posts when shared
- "Connected" status / mutual connections
- Reply composer: **copy-to-clipboard only** (cannot send via API safely)
- Big "Open in LinkedIn" button to complete reply
- "Last LinkedIn DM" timestamp prominent (since not real-time)

### 5.5 Reply Behavior by Channel

**Gmail (real-time send):**
1. User types reply in Salesler composer
2. Clicks "Send"
3. Salesler sends via user's Gmail SMTP
4. Reply appears in Sent folder + Salesler timeline
5. Confirmation toast: "Email sent"

**Slack (real-time send via integration):**
1. User types reply in Salesler composer
2. Clicks "Send"
3. Salesler posts to Slack via Slack API
4. Message appears in Slack + Salesler timeline
5. Confirmation toast: "Message sent"

**Twitter (copy-to-clipboard):**
1. User generates or types reply in Salesler
2. Clicks "Copy & Open Twitter"
3. Text copied to clipboard
4. New tab opens with X DM thread (deep link)
5. User pastes (Cmd+V) and sends manually
6. Next time user opens this thread, Salesler captures the sent message

**LinkedIn (copy-to-clipboard):**
1. Same as Twitter
2. New tab opens with LinkedIn DM thread
3. User pastes and sends in LinkedIn
4. Next visit captures the sent message

### 5.6 AI Draft Reply Across Channels

AI follow-up draft works for all channels but adapts to channel context:

**Generation request includes:**
- Channel type
- Conversation history (all visible messages)
- Contact info
- Linked deal context (if any)
- User's brand voice settings

**Channel-specific formatting:**
- **Gmail:** Full email with greeting/signature, can be longer
- **Slack:** Casual tone, shorter, can use markdown
- **Twitter:** Strict character limits, very concise
- **LinkedIn:** Professional but personal, medium length

**UI:**
- "Draft AI Reply" button visible in all channel views (for paid tiers)
- Free tier: button visible but locked with upgrade prompt
- Draft generation shown in composer area
- User edits before sending/copying

---

## 6. Deal Linkage

### 6.1 Linking Conversations to Deals

**Automatic linkage (when possible):**
- If contact already exists and is linked to a deal, conversation auto-links
- New conversations from existing contact → suggests existing deal

**Manual linkage:**
- User can click "Link to deal" on any conversation
- Modal: search existing deals or create new
- Conversation linked, all future messages auto-link

### 6.2 Cross-Channel Deal Timeline

When viewing a deal, the timeline aggregates ALL channels:
- Gmail emails (sent and received)
- Slack messages
- Twitter DMs
- LinkedIn DMs
- Calendar events
- Voice memos
- Manual notes
- AI suggestions

All sorted chronologically with channel icons clearly visible.

### 6.3 Channel Context in Deal Pages

On the deal detail page, the timeline shows for each entry:
- Channel icon (clearly visible)
- Sender
- Snippet of content
- Timestamp
- "Open in [channel]" link

This visualizes the cross-channel sales conversation in one place — the multi-channel wedge made visible.

---

## 7. Edge Cases and Error Handling

### 7.1 LinkedIn UI Changes

**Issue:** LinkedIn frequently updates DOM structure, breaking selectors.

**Mitigation:**
- Use multiple selector strategies (class names, aria attributes, data attributes)
- Implement fallback selectors
- Log when capture fails (for debugging)
- Build automated tests that periodically verify selectors still work
- Push updates quickly when LinkedIn changes

### 7.2 User Not Logged Into LinkedIn

**Detection:**
- Check for presence of login form
- Check for "Sign in" buttons in expected positions

**Behavior:**
- Show overlay: "Please log into LinkedIn to use Salesler sync"
- Disable sync buttons
- Don't show errors that suggest extension is broken

### 7.3 Multiple LinkedIn Accounts (Personal + Business)

**Detection:**
- Extract LinkedIn user ID from DOM (logged-in account)
- Compare against last known account ID

**Behavior:**
- Show in Salesler which LinkedIn account a conversation came from
- Don't auto-merge data from different accounts
- Allow user to mark conversations as "from [account name]"

### 7.4 Thread Deleted or Inaccessible

**Detection:**
- Extension attempts to re-sync, gets 404 or different content
- LinkedIn shows "This conversation is no longer available"

**Behavior:**
- Mark conversation in Salesler as "Source no longer accessible"
- Preserve previously captured data
- Stop sync attempts for this thread
- Show indicator in Salesler UI

### 7.5 Contact Changed Profile URL

**Detection:**
- LinkedIn URL changed (rare, but happens with name changes)

**Behavior:**
- Don't auto-merge by name alone
- Show prompt: "This contact's LinkedIn URL changed. Is this the same person?"
- Allow manual confirmation/merge

### 7.6 Rate Limiting from Salesler Backend

**Scenario:** Extension sends too many sync requests in short time.

**Mitigation:**
- Backend rate-limits to 60 sync requests per minute per user
- Extension queues requests if rate limit hit
- Shows "Sync queued" indicator
- Retries with backoff

### 7.7 User Loses Internet Connection

**Behavior:**
- Extension detects network failure
- Queues sync data in chrome.storage.local
- Shows "Sync pending - reconnecting..." indicator
- Retries when connection restored
- Don't lose data

### 7.8 Extension Disabled or Uninstalled

**Cleanup:**
- On uninstall: chrome.storage cleared automatically by Chrome
- Salesler backend retains all synced data
- No active background processes to clean up
- User can reinstall and continue (data persists in Salesler)

### 7.9 Salesler Authentication Expired

**Detection:**
- Backend returns 401 on sync request

**Behavior:**
- Extension shows overlay: "Please sign in to Salesler"
- Click opens Salesler login in new tab
- After re-auth, extension picks up new JWT
- Pending syncs resume

### 7.10 LinkedIn Detection of Extension

**Risk:** LinkedIn may attempt to detect Chrome extensions and warn users.

**Mitigation:**
- Don't modify LinkedIn's DOM aggressively
- Don't intercept LinkedIn's network requests
- Don't inject conflicting CSS
- Keep extension footprint minimal
- Respect LinkedIn's rate limits when re-rendering UI

### 7.11 Cross-Origin Restrictions

**Issue:** Content script on linkedin.com sending data to api.salesler.com requires CORS.

**Solution:**
- Salesler backend includes proper CORS headers for extension origin
- Use `chrome.runtime.sendMessage` to background service worker for cross-origin requests
- Background service worker has broader permissions

---

## 8. Authentication

### 8.1 Initial Sign-In

1. User installs extension from Chrome Web Store
2. Extension shows "Sign in to Salesler" popup
3. Clicking opens new tab to `app.salesler.com/extension-auth`
4. User logs into Salesler (existing flow)
5. Salesler generates an extension-specific JWT (or uses existing)
6. JWT passed to extension via:
   - PostMessage from app.salesler.com tab
   - Or callback URL with token parameter
7. Extension stores JWT in chrome.storage.local (encrypted)
8. Extension popup shows "Signed in as [user email]"

### 8.2 Token Refresh

- JWT has 24-hour expiry
- Extension refreshes token in background using refresh token
- If refresh fails, prompts user to sign in again

### 8.3 Sign Out

- User can sign out from extension popup
- Clears JWT and refresh token from storage
- Future sync attempts show sign-in prompt
- Doesn't affect Salesler sessions in other tabs

---

## 9. Privacy and Security

### 9.1 Data Transmission

- All API calls use HTTPS
- JWT included as Bearer token in Authorization header
- Request body encrypted in transit (TLS)
- No sensitive data in URL parameters or logs

### 9.2 Data Storage in Extension

**chrome.storage.local stores:**
- JWT (current session token)
- Refresh token
- User's Salesler email
- List of synced thread IDs (for quick lookup)
- Sync queue (pending uploads if offline)

**Does NOT store:**
- LinkedIn or X session cookies
- Message content (only temporarily during capture)
- Personal information beyond what's needed

### 9.3 Data Storage in Salesler Backend

- All conversation data encrypted at rest (AES-256-GCM, per existing spec)
- LinkedIn/X message content stored as plain text but encrypted
- Profile URLs stored for future enrichment
- External thread IDs hashed (never store raw LinkedIn thread URLs in DB)

### 9.4 Privacy Policy Requirements

The Salesler privacy policy must explicitly state:
- What data the extension captures (conversation content, contact info)
- When it captures (only on user-initiated sync)
- Where it's stored (Salesler's secure backend)
- How long it's retained (until user deletes)
- User's right to delete captured data anytime
- That LinkedIn/X content captured is subject to those platforms' Terms too

### 9.5 GDPR Compliance

- User can export all captured conversation data (CSV/JSON)
- User can delete conversations and associated contacts
- "Right to be forgotten" implemented: full data deletion within 30 days
- Cookie/storage policy disclosed in privacy policy

---

## 10. Extension UI Components

### 10.1 Extension Icon (Toolbar)

When extension is installed, appears in Chrome toolbar:
- Default state: gray Salesler icon
- On LinkedIn/X message page: green icon (active)
- On synced thread: green icon with checkmark badge
- On error state: red icon with warning badge

Click opens popup showing:
- Sign-in status
- Recently synced threads (last 5)
- "Open Salesler" button
- Settings / Sign out links

### 10.2 In-Page Injected UI

**LinkedIn conversation page:**
- "Sync with Salesler" button in conversation header
- Position carefully chosen to not conflict with LinkedIn's UI
- Matches LinkedIn's button styling
- Tooltip: "Sync this conversation to your Salesler CRM"

**LinkedIn profile page:**
- "Save to Salesler" button below profile photo
- Smaller, secondary styling
- Tooltip: "Add this contact to Salesler"

**X conversation page:**
- "Sync with Salesler" button near X's conversation actions
- Adapts to X's styling

**X profile page:**
- "Save to Salesler" button near follow button

### 10.3 Notifications and Feedback

After sync action:
- Toast notification within page: "Synced to Salesler ✓"
- Auto-dismiss after 3 seconds
- Don't use chrome.notifications API (intrusive)

On error:
- Inline error in injected UI
- Clear message about what failed and what to do
- Don't redirect or open new tabs without user consent

---

## 11. Integration with Salesler Backend

### 11.1 Required API Endpoints

The extension needs these backend endpoints:

**POST /v1/channels/{platform}/sync-thread**
- Sync a conversation (initial or update)
- Returns: conversation_id, contact_id, deal_id (if linked)

**POST /v1/channels/{platform}/enrich-contact**
- Update contact with profile data
- Returns: contact_id, fields updated

**GET /v1/channels/{platform}/conversations**
- List user's conversations (for popup display)
- Filters: synced_only, last_n_days

**POST /v1/extension/heartbeat**
- Lightweight call to verify auth and connectivity
- Used by extension for periodic health checks

**DELETE /v1/conversations/{id}/sync**
- User-initiated: stop tracking a conversation
- Removes from sync list but preserves data

### 11.2 Data Models (Backend)

**Conversation entity:**
```
{
  id: uuid,
  user_id: uuid,
  workspace_id: uuid,
  platform: "gmail" | "slack" | "twitter" | "linkedin",
  external_thread_id: string (hashed),
  contact_id: uuid,
  deal_id: uuid | null,
  is_tracked: boolean,
  last_synced_at: timestamp,
  last_message_at: timestamp,
  created_at: timestamp,
  metadata: jsonb
}
```

**Activity entity (per message):**
```
{
  id: uuid,
  conversation_id: uuid,
  external_message_id: string (hashed),
  sender_type: "user" | "contact",
  content: text (encrypted),
  timestamp: timestamp,
  channel: string,
  has_attachments: boolean,
  metadata: jsonb
}
```

### 11.3 Sync Frequency Limits

To prevent abuse and respect LinkedIn/X:
- Max 60 sync requests per user per minute
- Max 10 conversations synced for first-time setup per user per day
- Backoff if errors detected

---

## 12. Testing Plan

### 12.1 Manual Testing Scenarios

**Happy path:**
1. Install extension, sign in
2. Open LinkedIn DM, click sync
3. Verify conversation appears in Salesler
4. Open Salesler, link conversation to deal
5. Return to LinkedIn, send a reply manually
6. Re-open thread, verify new message synced

**Edge cases:**
- Sign out and back in
- Switch between multiple LinkedIn accounts
- Thread with attachments
- Thread with shared posts/tweets
- Group conversation (should be disabled)
- Very long thread (100+ messages)
- LinkedIn temporarily unavailable
- Salesler backend temporarily down
- Network goes offline mid-sync

### 12.2 Compatibility Testing

Test on:
- Chrome (latest stable)
- Chrome (beta)
- Chrome on macOS, Windows, Linux
- Different LinkedIn UI languages (if applicable)
- Different X UI configurations

### 12.3 Compliance Testing

- Verify extension doesn't make automated network calls
- Verify no session cookie extraction
- Verify sync only on explicit user action
- Verify rate limiting works

### 12.4 Performance Testing

- Extension memory footprint
- Page load impact (should be < 100ms)
- Sync request size (should be < 50KB typical)
- No interference with LinkedIn/X performance

---

## 13. Chrome Web Store Submission

### 13.1 Listing Requirements

- Clear name: "Salesler — LinkedIn & Twitter CRM Sync"
- Detailed description (focus on user value, not technical features)
- Privacy policy URL (mandatory)
- Promotional images
- Screenshots showing the sync flow

### 13.2 Permissions Justification

Chrome Web Store requires justification for permissions:
- `storage`: Needed to track which conversations are synced (locally only)
- `activeTab`: Needed to read conversation content when user clicks sync
- `scripting`: Needed to inject sync buttons into LinkedIn/X UI
- `host_permissions for linkedin.com/x.com`: Needed to read conversation data on those sites
- `host_permissions for salesler.com`: Needed to send data to Salesler backend

### 13.3 Review Considerations

- LinkedIn may complain to Chrome Web Store about extension
- Have privacy policy ready
- Make user-initiated nature very clear in description
- Don't claim "automatic" sync capabilities

---

## 14. Future Enhancements (Not v1)

### 14.1 v1.5

- Group conversation support
- Bulk sync (with rate limiting)
- Smart suggestions (which conversations to sync first)
- Profile change detection
- Conversation export

### 14.2 v2.0

- Outlook integration (for non-Gmail users)
- WhatsApp Business integration (if API access available)
- Telegram Business integration
- Smart AI replies suggested inline within LinkedIn/X UI
- Per-channel analytics

### 14.3 Considered But Rejected

- Automatic background sync without user click — ToS violation
- Session cookie extraction — High ban risk
- Cold outreach automation — Not Salesler's positioning
- Mobile app version — Chrome extensions don't run on mobile

---

## 15. Implementation Order (Suggested)

If implementing this gradually:

**Week 1: Foundation**
- Manifest v3 setup
- Authentication flow with Salesler backend
- Extension popup UI
- Backend endpoints (sync-thread)

**Week 2: LinkedIn**
- Content script for LinkedIn message pages
- DOM parsing for messages
- "Sync with Salesler" button injection
- Sync flow with backend

**Week 3: X (Twitter)**
- Content script for X message pages
- DOM parsing for X DMs
- Button injection
- Sync flow

**Week 4: Channels UI in Salesler**
- Rename Mailbox → Channels in app
- Add top header tabs (All / Gmail / Slack / Twitter / LinkedIn)
- Filter conversation list by channel
- Channel-aware conversation view

**Week 5: Profile Enrichment**
- LinkedIn profile page content script
- X profile page content script
- "Save to Salesler" buttons on profiles
- Enrichment flow

**Week 6: Edge Cases & Polish**
- Error handling
- Rate limiting
- Offline support
- UI polish
- Testing

**Week 7: Chrome Web Store Submission**
- Privacy policy
- Listing assets
- Documentation
- Submit for review

---

## 16. Success Metrics

Post-launch, track:

- Number of extensions installed
- Active users (sync at least once per week)
- Threads synced per user per week
- Conversion rate from extension install → paid Salesler subscription
- Support tickets related to extension
- Chrome Web Store rating
- LinkedIn account bans reported by users (target: zero)

---

## Open Questions

1. Should the extension include a "save to deal" shortcut directly from LinkedIn (e.g., "Save this conversation to existing deal X")?
2. Should there be a "preview before sync" step where user reviews what's being captured?
3. How should the extension handle organization-wide LinkedIn pages (companies, not individuals)?
4. Should X spaces/communities be captured if user is in DM with someone from there?
5. What's the right cadence for prompting users to re-enrich stale profile data (every 30 days? 90 days?)?

---

## Approval Required Before Implementation

Before Claude CLI begins implementation, confirm:

1. Privacy policy is drafted and covers extension data handling
2. Chrome Web Store developer account is created
3. Salesler backend has the required API endpoints designed
4. Brand assets (icons, screenshots) are prepared
5. Testing accounts on LinkedIn/X are ready (not your primary accounts)

