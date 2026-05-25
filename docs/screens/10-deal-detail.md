# Screen 10: Deal Detail

**Route:** `/deals/[id]`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.3
**Type:** App (detail screen)

## Purpose

Complete context for a single deal: all interactions across all channels, AI suggestions, linked proposals, and quick actions. The "command center" for closing.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [← Back to Pipeline]                                         │
│ ┌────────────────────────────────────────────────────────┐  │
│ │ DEAL HEADER                                            │  │
│ │ Name • Stage ▼ • Value • Close Date • Owner            │  │
│ └────────────────────────────────────────────────────────┘  │
│ ┌────────────────────────────┬───────────────────────────┐  │
│ │ MAIN COLUMN (70%)          │ CONTEXT COLUMN (30%)      │  │
│ │                            │                           │  │
│ │ Notes (pinned)             │ Contact Card              │  │
│ │ Linked Proposals           │ AI Assistant              │  │
│ │ Activity Timeline          │ Files / Voice Memos       │  │
│ │   - emails                 │ Deal Actions              │  │
│ │   - calls                  │  (Mark Won/Lost, etc)     │  │
│ │   - notes                  │ Tags                      │  │
│ │   - proposals              │                           │  │
│ │   - AI events              │                           │  │
│ └────────────────────────────┴───────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Deal Header

**Components:**
- Back link → returns to pipeline (preserves filters)
- Deal name (large, editable inline on click)
- Stage selector (dropdown showing all stages, color-coded)
- Value (editable inline, currency-formatted)
- Close date (date picker)
- Owner avatar + name (Team tier only, click to reassign)
- Status indicator (Open / Won / Lost)
- 3-dot menu: Mark Won, Mark Lost, Snooze, Duplicate, Delete

**Behavior:**
- Inline edits auto-save on blur with 500ms debounce
- Stage change → triggers WebSocket update to team members
- Owner change → notification to new owner
- Mark Won/Lost → opens reason modal, then locks deal in terminal stage

**API:**
- `GET /api/deals/[id]` — full deal data
- `PATCH /api/deals/[id]` — update any field
- `POST /api/deals/[id]/close` — { result, reason }

### Section 2: Notes (Pinned)

**Purpose:** Free-form notes the user wants always visible.

**Components:**
- Pinned at top of main column
- Rich text area (basic: bold, italic, lists, links — no images in v1)
- "Last edited [timestamp] by [user]"
- Click to edit inline
- Empty state: "Add notes about this deal — they'll be pinned here"

**Behavior:**
- Auto-save on blur
- Markdown-style shortcuts supported
- Notes don't show in activity timeline (they're persistent context, not events)

**API:**
- `PATCH /api/deals/[id]/notes` — { notes: string }

### Section 3: Linked Proposals

**Components:**
- Section heading: "Proposals" + count
- Card list for each proposal:
  - Title
  - Status badge (Draft / Sent / Viewed / Accepted / Rejected)
  - Value
  - Sent date or "Not sent"
  - View count (if sent)
  - "Open" link → opens proposal editor (Screen 16)
- "+ Create Proposal" button → opens new proposal flow (Screen 15) pre-linked to this deal

**Behavior:**
- Click proposal card → /proposals/[id]
- New proposal button → /proposals/new?dealId=[currentId]
- Empty state: "No proposals yet. Create one in 90 seconds."

**API:**
- `GET /api/deals/[id]/proposals` — proposals linked to this deal

### Section 4: Activity Timeline

**Purpose:** Chronological feed of all interactions and events for this deal.

**Components:**
- Section heading: "Activity"
- Filter chips (top of timeline): All / Email / Calls / Notes / Proposals / AI Events / Manual
- Vertical timeline, newest first
- Each event has:
  - Channel/type icon
  - Timestamp (relative + absolute on hover)
  - Title/summary
  - Expandable content (click to expand full email/transcript/etc.)
  - Source attribution (e.g., "from john@acme.com" or "AI")

**Event types:**
- **Email received** — preview, sender, expand to full message
- **Email sent** — preview, recipient, expand
- **Calendar event** — title, time, attendees, "Notes" link
- **Voice memo** — duration, transcript, AI summary, audio playback
- **Manual note** — user-added inline note
- **Slack message** — preview, channel
- **X/LinkedIn DM** — preview, handle
- **Proposal event** — sent, viewed (with duration), accepted, rejected
- **Stage change** — old stage → new stage, by whom
- **AI action** — "AI drafted follow-up", "AI flagged as slipping"
- **System event** — deal created, owner changed

**Behavior:**
- Click event → expand inline OR open in side panel
- Reply directly to emails inline (composes new reply in app)
- Long timeline: infinite scroll with date headers ("Today", "Yesterday", "Last week")
- Add manual note: floating "+ Add Note" button at top

**API:**
- `GET /api/deals/[id]/activity?cursor=&filter=` — paginated activity
- `POST /api/deals/[id]/activity/note` — add manual note
- `WS /api/ws/deals/[id]` — real-time activity updates

### Section 5: Contact Card (Right Column)

**Components:**
- Primary contact: avatar, name, role
- Email (click to compose), phone (click to copy), LinkedIn link (opens in new tab)
- Company: name, industry, website
- "View full contact" link → /contacts/[id]
- "Add another contact" button (for multi-contact deals)

**Behavior:**
- Click email → opens compose with this contact pre-filled
- Click company → /contacts/[companyId] (company detail)

### Section 6: AI Assistant Card

**Purpose:** Suggest next actions based on deal context.

**Components:**
- Heading: "✨ AI Assistant"
- "What should I do next?" — generated suggestion (Sonnet 4.5)
  - Example: "John hasn't replied in 5 days. Consider sending a follow-up that acknowledges the silence and offers a low-pressure check-in."
- Quick action buttons:
  - "Draft follow-up" — opens AI draft modal
  - "Summarize this deal" — opens summary modal
  - "Find objections" — analyzes recent messages for objections
  - "Suggest next meeting time" — based on cadence

**Behavior:**
- Suggestion auto-generated, refreshes every 24h or on significant new activity
- Click action → AI generates content, user reviews before sending

**API:**
- `POST /api/deals/[id]/ai/suggest` — get next action
- `POST /api/deals/[id]/ai/draft-followup` — draft message
- `POST /api/deals/[id]/ai/summarize` — generate summary

### Section 7: Files & Voice Memos

**Components:**
- Heading: "Files"
- List of files attached to this deal:
  - Email attachments (auto-pulled)
  - Voice memo recordings with transcripts
  - Manually uploaded files (V2)
- Each item: filename, size, source, date

**Behavior:**
- Click file → preview or download
- Voice memos: inline player + transcript expansion + AI summary

### Section 8: Deal Actions (Bottom of Right Column)

**Components:**
- Tags input (autocomplete, multi-select)
- Mark Won button (primary, green)
- Mark Lost button (secondary, gray)
- Snooze dropdown: 1 day / 3 days / 1 week / Custom
- Delete button (destructive, requires confirmation)

**Behavior:**
- Mark Won/Lost → modal asking for reason (optional but recommended)
- Snooze → removes from "Needs Attention" until snooze expires
- Delete → soft-delete with 30-day recovery window

**API:**
- `POST /api/deals/[id]/tags` — update tags
- `POST /api/deals/[id]/snooze` — snooze
- `DELETE /api/deals/[id]` — soft-delete

## Empty States

- No activity yet: "No activity yet — interactions will appear here as conversations happen"
- No contact: "Add a contact to track conversations" + button
- No notes: "Pin notes here for quick reference"

## Loading States

- Full skeleton on initial load
- Section-by-section progressive enhancement
- AI suggestion shows "Thinking..." with subtle pulse

## Error States

- Section-level error boundaries
- Failed inline edit: revert + toast
- Failed AI suggestion: "Couldn't generate — retry" button

## Mobile / PWA Adaptations

- Single column layout (context column stacks below main)
- Tabbed switch between Main and Context: [Activity] [Details]
- Activity events: collapsed by default, expand on tap
- Floating action button for quick "Draft follow-up"

## Real-time

- WebSocket subscription to deal-specific channel
- New emails appear in activity in real-time
- Stage changes from other team members reflected instantly
- Proposal view events stream in

## API Endpoints Summary

- `GET /api/deals/[id]`
- `PATCH /api/deals/[id]`
- `DELETE /api/deals/[id]`
- `POST /api/deals/[id]/close`
- `POST /api/deals/[id]/snooze`
- `PATCH /api/deals/[id]/notes`
- `PATCH /api/deals/[id]/tags`
- `GET /api/deals/[id]/activity`
- `POST /api/deals/[id]/activity/note`
- `GET /api/deals/[id]/proposals`
- `POST /api/deals/[id]/ai/suggest`
- `POST /api/deals/[id]/ai/draft-followup`
- `POST /api/deals/[id]/ai/summarize`
- `WS /api/ws/deals/[id]`

## Notes

- Deal detail is the most data-rich page — performance is critical
- Activity timeline can be hundreds of items for old deals — virtualize
- AI suggestions: cache for 24h, regenerate on significant events
- Multi-contact deals: support primary + secondary contacts (V1.5)
- "Compare to similar past deals" (V2)
- Deal templates for common patterns (V2)
