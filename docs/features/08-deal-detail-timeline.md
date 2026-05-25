# Feature: Deal Detail & Activity Timeline

**Category:** Pipeline
**Tier availability:** All tiers
**Status:** v1
**Build sprint:** Sprint 2
**Related screens:** Screen 10 (Deal Detail)
**Dependencies:** Auto-Built Pipeline, Aggregated Inbox, AI Follow-up Drafts, Real-time WebSocket

---

## Overview

The command center for a single deal. Aggregates every interaction (emails, Slack, X, LinkedIn, voice memos, meetings, notes, AI events) into a single chronological timeline. Includes inline notes, AI suggestions, linked proposals, and deal actions.

## Goals

- **User:** Never lose context on a deal; know everything that happened without context-switching
- **Differentiation:** No CRM aggregates conversations across email + Slack + X + LinkedIn natively

## User Stories

- As a user, I want to see every conversation related to a deal in one timeline
- As a user, I want to draft a follow-up reply directly from the deal page
- As a user, I want AI to suggest what to do next based on context
- As a user, I want pinned notes that persist (separate from chronological activity)
- As a user, I want to see linked proposals and their status

## Detailed Behavior

### Header
- Deal name (inline editable)
- Stage selector (dropdown)
- Value (inline editable, currency-formatted)
- Close date (date picker)
- Owner (Team tier only, dropdown to reassign)
- Status: Open / Won / Lost
- 3-dot menu: Mark Won/Lost, Snooze, Duplicate, Delete

### Notes (Pinned, Always Visible)
- Rich textarea (basic formatting: bold, italic, lists, links)
- Auto-save on blur (500ms debounce)
- Markdown shortcuts supported
- "Last edited [time] by [user]"

### Activity Timeline
- Chronological feed, newest first
- Filter chips: All | Email | Slack | X | LinkedIn | Voice | Meetings | Notes | AI | Stage Changes
- Event types and their displays:
  - **Email received/sent:** sender, subject preview, expand for full HTML body
  - **Slack message:** channel/DM, sender, preview
  - **X/LinkedIn DM:** handle, preview (read-only, can't reply from app)
  - **Voice memo:** duration, transcript preview, audio playback, AI summary
  - **Calendar event:** title, time, attendees
  - **Manual note:** body, author, timestamp
  - **Proposal event:** sent / viewed (with duration) / accepted / rejected
  - **Stage change:** old → new, by whom
  - **AI event:** "AI drafted follow-up", "AI flagged as slipping"

### Inline Reply
- For email activities: "Reply" button → opens compose inline
- Sends via user's connected Gmail SMTP/API
- AI Draft button → generates contextual draft

### AI Assistant (Sidebar)
- "What should I do next?" — single AI-generated suggestion
- Quick actions: Draft follow-up, Summarize deal, Find objections, Suggest next meeting time
- Suggestion regenerates every 24h or on significant new activity

### Linked Proposals
- List of proposals associated with deal
- Each: title, status, value, view count
- "+ Create Proposal" → opens new proposal flow pre-linked

### Contact Card (Sidebar)
- Primary contact: avatar, name, role, email
- Company info, website
- "View full contact" → Screen 13

### Deal Actions
- Tags (multi-select)
- Mark Won / Mark Lost (with reason modal)
- Snooze: 1d, 3d, 1w, custom
- Delete (soft, 30d recovery)

## Acceptance Criteria

### Header
- [ ] Inline edits auto-save on blur with 500ms debounce
- [ ] Stage change triggers WebSocket broadcast
- [ ] Owner change → notification to new owner
- [ ] Mark Won/Lost opens reason modal, locks deal in terminal stage

### Notes
- [ ] Notes don't appear in activity timeline (they're persistent context)
- [ ] Auto-saves to `deal.notes` field
- [ ] Optimistic UI: type shows immediately, saved indicator after server confirm
- [ ] Markdown rendering visible (bold, italic, lists, links)

### Timeline
- [ ] All activity types render correctly with appropriate icons
- [ ] Chronological order (newest first)
- [ ] Filter chips work correctly (single or combined)
- [ ] Date dividers ("Today", "Yesterday", "Last week", specific dates)
- [ ] Infinite scroll for long histories (cursor-based pagination)
- [ ] Each event expandable for full content
- [ ] HTML emails rendered safely (sanitized)
- [ ] Voice memos playable inline with transcript

### Inline Reply
- [ ] Reply button visible on email activities
- [ ] Compose opens inline (not in modal)
- [ ] Sends via user's connected Gmail
- [ ] AI Draft button generates contextual response (Feature 12)
- [ ] Successful send adds new activity to timeline
- [ ] Failed send: preserves draft, retry button

### AI Assistant
- [ ] Suggestion generated within 5s on deal load (cached 24h)
- [ ] "Draft follow-up" opens modal with AI-generated content
- [ ] "Summarize deal" produces 2-3 paragraph summary
- [ ] All AI actions respect tier (Solo+ for AI suggestions)

### Linked Proposals
- [ ] All proposals associated with deal listed
- [ ] Status badge color-coded
- [ ] Click → opens proposal editor
- [ ] "Create Proposal" pre-fills deal context

### Deal Actions
- [ ] Mark Won/Lost shows reason capture modal
- [ ] Snooze removes from Needs Attention until expires
- [ ] Delete confirms before action; soft-delete with 30d recovery

### Real-time
- [ ] WebSocket subscribed to deal channel on mount
- [ ] New activity appears live (e.g., email arrives while viewing)
- [ ] Stage changes from teammates reflected
- [ ] Proposal view events stream in

### Performance
- [ ] Initial load <1.5s
- [ ] Timeline virtualized when >100 events
- [ ] Each section's failure doesn't crash whole page (error boundaries)

## API Contracts

```
GET /api/deals/[id]
Response: {
  deal: { id, name, stage, value, ... },
  contact: {...},
  company: {...},
  notes: string,
  linkedProposals: [...],
  aiSuggestion: { text, generatedAt } | null
}

PATCH /api/deals/[id]
Request:  { name?, stage?, value?, closeDate?, ownerId?, tags? }
Response: { deal }

PATCH /api/deals/[id]/notes
Request:  { notes: string }
Response: { success, lastEditedAt }

GET /api/deals/[id]/activity?cursor=&filter=
Response: { events: [...], cursor }

POST /api/deals/[id]/activity/note
Request:  { body }
Response: { activity }

POST /api/deals/[id]/snooze
Request:  { until: ISO timestamp }
Response: { success }

POST /api/deals/[id]/close
Request:  { result: 'won' | 'lost', reason? }
Response: { deal }

DELETE /api/deals/[id]
Response: { scheduledDeletionAt }  // soft delete, 30d recovery

POST /api/deals/[id]/ai/suggest
Response: { suggestion: string }

POST /api/deals/[id]/ai/summarize
Response: streams summary

POST /api/deals/[id]/ai/draft-followup
Request:  { context? }
Response: streams draft

WS /api/ws/deals/[id]
Messages: { type: 'activity', activity } | { type: 'deal_updated', deal } | ...
```

## Data Model

```
Deal (extended from Feature 06)
Additional attributes:
  - notes (rich text / markdown, max 10000 chars)
  - notesEditedAt, notesEditedBy
  - aiSuggestion: { text, generatedAt, expiresAt }
  - snoozedUntil (timestamp or null)
  - lastViewedAt: { [userId]: timestamp }  // for "team member is viewing" indicator (V2)

Activity (defined in Feature 06)
All event types stored as Activity records with `type` discriminator.
```

## AI Prompts

### Next Action Suggestion (Sonnet 4.5)

```
System: You are a sales coach for a founder running a deal. Given full context (recent emails, deal stage, last activity), suggest the next best action. Be specific, brief, and actionable.

User:
Deal: {name}
Stage: {stage}, in stage for {days} days
Value: {value}
Last activity: {summary}
Recent emails: {last_5_messages_summary}

Output: 1-2 sentence suggestion. Examples:
- "John hasn't replied in 5 days. Send a low-pressure check-in acknowledging the silence."
- "They viewed the proposal twice yesterday. Ask if they have questions before the price expires."

Model: Sonnet 4.5
Max tokens: 150
Prompt caching: system prompt
```

### Deal Summary (Sonnet 4.5)

```
System: Summarize a sales deal in 2-3 paragraphs covering: current status, key conversation points, blockers/objections, recommended next steps.

User:
Deal: {name}
All activity: {recent_50_events}

Model: Sonnet 4.5
Max tokens: 800
```

## Edge Cases

- **Deal with 500+ activities:** Virtualize timeline, lazy-load older events
- **HTML email with broken markup:** Sanitize aggressively, fall back to plain text if needed
- **Voice memo recording failed transcript:** Show "Transcription failed" with audio playback still available
- **AI suggestion API down:** Show "Couldn't generate suggestion" inline, don't block other features
- **User deletes deal then activity arrives (sync delay):** Activity goes to "orphan" bucket, lost; rare in practice
- **Snooze past in past (e.g., user manually edits):** Treat as not snoozed
- **Reply fails because Gmail token expired:** Preserve draft, prompt to reconnect Gmail

## Testing Steps

### Test 1: Activity Timeline Rendering
1. Open deal with 20+ activities of mixed types
2. Verify: all types render with correct icons
3. Verify: chronological order, date dividers
4. Apply filter "Email only"
5. Verify: only email events visible

### Test 2: Inline Email Reply
1. Open deal, click Reply on an email activity
2. Type message, click Send
3. Verify: SMTP send succeeds
4. Verify: new "email_sent" activity added to timeline
5. Verify: appears in user's Gmail Sent folder

### Test 3: AI Draft Follow-up
1. Open deal with recent email
2. Click "Draft follow-up" in AI Assistant
3. Verify: modal opens with streaming AI response
4. Verify: draft references actual deal context
5. Edit, send → activity added

### Test 4: Notes Auto-save
1. Open deal, type in Notes area
2. Click elsewhere to blur
3. Verify: "Saving..." → "Saved" indicator
4. Reload page → notes persist

### Test 5: Snooze
1. Click Snooze → 3 days
2. Verify: deal removed from Needs Attention on dashboard
3. After 3 days (or simulated): deal returns

### Test 6: Real-time Activity
1. User A viewing deal
2. User B (or sync system) adds activity
3. Verify: User A sees new activity slide in within 2s

### Test 7: Soft Delete & Recovery
1. Delete deal
2. Verify: removed from pipeline, `deletedAt` set
3. Verify: support tool can restore within 30 days
4. After 30d: hard delete (cascade activities, free up storage)

## Performance Targets

- Initial render: <1.5s
- AI suggestion: <5s (Sonnet streaming)
- Activity timeline scroll smooth at 60fps
- WebSocket update latency: <2s
- Notes save: <500ms

## Out of Scope (v2+)

- Multiple contacts per deal — v1.5
- Deal templates — v2
- Custom fields — v2
- @mentions in notes (team collab) — v2
- Inline comments on specific activities — v2
- Linking deals together (parent-child) — v2
- Deal comparison view (compare similar past deals) — v2
- AI-powered email tone matching — v2
- Activity feed export — v2

## Notes

- **Timeline is the most data-rich page in the app.** Performance must be excellent.
- **Activity is append-only mostly:** simplifies caching; client can keep cache + WebSocket appends
- **Section-level error boundaries:** if AI suggestion API fails, don't crash whole page
- **HTML sanitization:** use DOMPurify; whitelist safe tags only
- **AI cost monitoring:** suggestions cache 24h to reduce cost; summaries on-demand only
- **Voice memo playback:** lazy-load audio file; don't block timeline render
