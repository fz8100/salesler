# Feature: Aggregated Inbox

**Category:** Communications
**Tier availability:** All tiers
**Status:** v1
**Build sprint:** Sprint 4
**Related screens:** Screen 11 (Inbox)
**Dependencies:** Gmail Integration, Slack Integration, Chrome Extension, Email Classification, WebSocket

---

## Overview

Single unified inbox showing every sales conversation across email, Slack, X DMs, LinkedIn DMs. Thread-based view with reply capability for email and Slack. Power feature for managing all founder-led sales touchpoints in one place.

## Goals

- **User:** Never miss a conversation; one mental model instead of 4 inboxes
- **Differentiation:** No CRM has aggregated email + Slack + DMs natively
- **Productivity:** Triage all sales conversations in 5 minutes/day

## User Stories

- As a user, I want to see all sales conversations in one feed regardless of channel
- As a user, I want to filter by channel when I need to focus
- As a user, I want to reply directly without switching apps
- As a user, I want unread/read state synced to source platform where possible
- As a user, I want to link a conversation to a deal manually if AI didn't

## Detailed Behavior

### Inbox List View
Left panel: conversation list, newest first.
Each item shows:
- Channel icon (Gmail/Slack/X/LinkedIn)
- Sender name + avatar
- Preview line (first 80 chars of latest message)
- Timestamp (relative: "2m", "1h", "Yesterday")
- Unread badge (bold)
- Deal link badge (if linked)

### Detail Pane (Right)
- Full thread shown when conversation selected
- Messages chronological, newest at bottom
- Each message: sender, timestamp, body, attachments
- Reply composer at bottom (for email/Slack); read-only for X/LinkedIn DMs (with link "Reply in [platform]")

### Filters
Top toolbar:
- Channel: All | Email | Slack | X | LinkedIn
- Status: All | Unread | Linked to deal | Unlinked
- Search: full-text across subjects + body
- Sort: Recent activity (default) | Oldest unread

### Actions Per Conversation
- Mark read/unread
- Archive (removes from default view; still searchable)
- Link to deal (manual override if AI didn't auto-link)
- Create deal (if not yet linked)
- Snooze (return to inbox later)

### Reply Composer
- Inline expand on click
- Email: subject (prefilled "Re:"), body, send via user's connected account
- Slack: body only, send to original channel/thread
- AI draft button (Feature 17)
- Attachments (V1.5)

### Conversation Linking
- Each conversation has `dealId` (null if unlinked)
- AI auto-links during ingestion (Feature 06)
- User can manually:
  - Link to existing deal (typeahead picker)
  - Create new deal from conversation
  - Unlink (rare)

## Acceptance Criteria

### List View
- [ ] Conversations from all enabled channels merged
- [ ] Sorted by `lastMessageAt` DESC by default
- [ ] Channel icons distinct and recognizable
- [ ] Unread items visually distinct (bold + badge)
- [ ] Infinite scroll: load 50, then more on scroll
- [ ] Empty state when no conversations: friendly illustration + tip

### Detail Pane
- [ ] Selected conversation loads within 500ms
- [ ] All messages in thread visible (chronological)
- [ ] Email HTML rendered safely (sanitized via DOMPurify)
- [ ] Attachments shown with filename + size; click to download
- [ ] Sender avatars rendered (or initials fallback)

### Filters
- [ ] Channel filter chips: click to filter
- [ ] Search debounced 250ms; server-side full-text
- [ ] Filters combinable (channel + status + search)
- [ ] URL state preserved (?channel=email&status=unread)

### Reply
- [ ] Composer appears on click "Reply"
- [ ] Email: subject + body fields; AI draft button
- [ ] Slack: body only; AI draft button
- [ ] Send button disabled while sending; loading state
- [ ] Successful send: composer collapses, new message appears in thread
- [ ] Failed send: error toast, draft preserved
- [ ] X/LinkedIn: read-only with "Reply in [platform]" link out

### Read State Sync
- [ ] Marking read in app marks read in Gmail (via IMAP \Seen flag or Gmail API)
- [ ] Marking unread in app does same in reverse
- [ ] Slack: respect Slack's read state where possible

### Real-time
- [ ] New message arrives → conversation moves to top with unread badge
- [ ] WebSocket pushes notifications
- [ ] Currently-viewed conversation: new message appended inline

### Manual Linking
- [ ] "Link to deal" opens typeahead picker
- [ ] Creates Deal-Conversation link record
- [ ] All future messages in conversation route to that deal

### Performance
- [ ] List virtualized when >100 conversations
- [ ] Detail pane lazy-loads attachments
- [ ] Search returns within 500ms

## API Contracts

```
GET /api/inbox?channel=&status=&search=&cursor=
Response: {
  conversations: [{
    id, channel, participant, subject, lastMessageAt,
    preview, unread, dealId, messageCount
  }],
  cursor
}

GET /api/inbox/conversations/[id]
Response: {
  conversation: {...},
  messages: [{ id, sender, body, html, timestamp, attachments }]
}

POST /api/inbox/conversations/[id]/reply
Request:  { body, subject? }
Response: { message }
(routes to gmail SMTP or Slack chat.postMessage based on channel)

PATCH /api/inbox/conversations/[id]/read
Request:  { read: bool }
Response: { success }

POST /api/inbox/conversations/[id]/archive
Response: { success }

POST /api/inbox/conversations/[id]/snooze
Request:  { until: ISO timestamp }
Response: { success }

POST /api/inbox/conversations/[id]/link-deal
Request:  { dealId } | { newDeal: { name, stage, value? } }
Response: { dealId }

POST /api/inbox/conversations/[id]/unlink
Response: { success }

WS /api/ws/inbox
Messages:
  { type: 'new_message', conversation, message }
  { type: 'conversation_updated', conversation }
  { type: 'read_state_changed', conversationId, read }
```

## Data Model

```
Conversation
PK: WORKSPACE#[id]
SK: CONV#[id]
Attributes:
  - id (uuid)
  - channel: 'gmail' | 'slack' | 'twitter_dm' | 'linkedin_dm'
  - externalId  (Gmail thread ID, Slack channel+thread_ts, etc.)
  - participantId (contact ID)
  - participantHandle (e.g. email or @handle)
  - subject  (email subject or first message preview)
  - lastMessageAt
  - unread (bool)
  - archived (bool)
  - snoozedUntil
  - dealId (null if unlinked)
  - messageCount

GSI1: PK=WORKSPACE#[id], SK=CONV_BY_TIME#[lastMessageAt]  — default sort
GSI2: PK=DEAL#[id], SK=CONV#[id]  — conversations per deal

# Messages stored as Activity records (Feature 06 schema)
# Each Activity has conversationId field linking back
```

## Edge Cases

- **Same thread split across multiple emails (subject change):** treat as new conversation by default; user can manually merge later (V1.5)
- **Conversation participant unknown (no contact match):** still create conversation with `participantHandle` set; contact unresolved
- **Reply send fails due to integration error:** preserve draft, show retry banner with link to /settings/integrations
- **Conversation linked to deleted deal:** unlink automatically, show notice on conversation
- **User archives 100s of conversations:** archive should be near-instant; use soft flag, not delete
- **Long thread (50+ messages):** lazy-load older messages on scroll up; "Load older" link
- **Email with inline images:** render via secure proxy; don't load directly from external sources (privacy/security)
- **Attachment >10MB:** show preview + download link; don't auto-load
- **Spam/marketing email misclassified as sales:** appears in inbox; user marks "not sales" → filtered out (Feature 10)

## Testing Steps

### Test 1: Aggregated View
1. Connect Gmail + Slack
2. Receive: email from prospect A, Slack DM from prospect B, email from prospect C
3. Open inbox
4. Verify: all 3 conversations visible, sorted by recency
5. Verify: channel icons correct

### Test 2: Filter by Channel
1. Click "Slack" filter chip
2. Verify: only Slack conversations visible
3. URL updates to `?channel=slack`
4. Click "All"
5. Verify: all channels visible

### Test 3: Reply via Email
1. Open email conversation
2. Click Reply, type message, Send
3. Verify: SMTP send to original sender
4. Verify: new message appears in thread
5. Verify: appears in Gmail Sent folder

### Test 4: Reply via Slack
1. Open Slack conversation
2. Type reply, send
3. Verify: posted in correct Slack thread
4. Verify: appears in app thread inline

### Test 5: Read State Sync
1. Mark email conversation as read in app
2. Check Gmail (web)
3. Verify: same conversation marked read in Gmail

### Test 6: Real-time Update
1. Inbox open in browser tab
2. Send test email to user
3. Verify: conversation pops to top within 5s
4. Verify: unread badge visible

### Test 7: Manual Link to Deal
1. Open unlinked conversation
2. Click "Link to deal" → search "Acme"
3. Select Acme Corp deal
4. Verify: conversation now linked
5. Verify: all messages in conv appear in Acme deal timeline

### Test 8: Archive
1. Click Archive on a conversation
2. Verify: removed from default view
3. Filter to "Archived"
4. Verify: still findable
5. Click Unarchive → returns to inbox

## Performance Targets

- Inbox load: <1s for 100 conversations
- Conversation detail load: <500ms
- Reply send: <2s (email), <1s (Slack)
- Search results: <500ms
- Real-time update: <5s end-to-end

## Out of Scope (v2+)

- Multi-account quick switching (send from any connected account) — v1.5
- Email scheduling (send later) — v2
- Snooze conversation back to inbox — v1.5 (partial: backend supports, UI v1.5)
- Email templates / quick replies — v2
- Bulk operations (archive multiple) — v2
- Conversation labels/tags — v2
- Customer history sidebar (past deals with same contact) — v2
- Email tracking (read receipts) — v2
- Merging split conversations — v1.5

## Notes

- **HTML rendering is the trickiest part of inbox** — sanitize aggressively, isolate via iframe sandbox if needed
- **Read-state sync is bidirectional but eventually consistent:** acceptable lag <30s
- **Reuse Opsler:** any existing rich-text composer; HTML sanitization patterns
- **Conversation = thread**, multiple messages within. Don't conflate.
- **WebSocket subscription** lifecycle: subscribe on mount, unsubscribe on navigate away to save resources
- **Avoid email tracking pixel inclusion:** doesn't fit our brand; legal in some jurisdictions, sketchy in others
