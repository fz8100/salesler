# Screen 11: Inbox / Conversations

**Route:** `/inbox`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.4
**Type:** App (primary screen)

## Purpose

Single aggregated view of all sales-related conversations across channels (email, Slack, X DMs, LinkedIn DMs, voice). Reply, route, and link to deals without channel-switching.

## Layout

```
┌──────────────────────────────────────────────────────────────────┐
│ [Side Nav]   ┌──────────────┬───────────────┬──────────────────┐ │
│              │ CONV LIST    │ THREAD        │ DEAL CONTEXT     │ │
│              │ (240px)      │ (flexible)    │ (320px)          │ │
│              │              │               │                  │ │
│              │ [Filters]    │ Header        │ Linked deal      │ │
│              │ [Search]     │   contact     │ AI suggestions   │ │
│              │              │   channel     │ Quick actions    │ │
│              │ Conv 1       │               │                  │ │
│              │ Conv 2 ●     │ Message 1     │                  │ │
│              │ Conv 3       │ Message 2     │                  │ │
│              │ Conv 4 ●     │ Message 3     │                  │ │
│              │ ...          │ ...           │                  │ │
│              │              │               │                  │ │
│              │              │ [Reply box]   │                  │ │
│              └──────────────┴───────────────┴──────────────────┘ │
└──────────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Conversation List (Left, 240px)

**Components:**

*Filter bar at top:*
- Tabs/chips: All | Unread | Email | Slack | X | LinkedIn | Voice
- Search input
- Sort dropdown: Most recent | Oldest unread | High priority

*List items:*
Each conversation shows:
- Contact avatar (or initials)
- Contact name + company (small text)
- Channel icon (top-right of avatar)
- Subject or last message snippet (1-2 lines)
- Timestamp (relative: "2h ago", "Yesterday")
- Unread indicator (dot or bold text)
- Linked deal indicator (subtle pill: "Acme Deal")
- Priority indicator (flag/star if AI marked important)

**Behavior:**
- Click → loads thread in middle column
- Active conversation highlighted
- Long-press / right-click → context menu: Mark read/unread, Archive, Assign to deal, Mute
- Real-time: new conversations slide in at top
- Pagination: infinite scroll with date dividers ("Today", "This week", "Earlier")
- Drag (V2): drag conversation onto deal in sidebar to link

**Filter behavior:**
- Channel tabs filter the list
- Search: full-text across sender, subject, message body
- "Unread" tab: shows only unread, badge with count

**API:**
- `GET /api/inbox/conversations?channel=&search=&cursor=`
- `PATCH /api/inbox/conversations/[id]` — mark read/unread, archive
- `WS /api/ws/inbox` — real-time new messages

### Section 2: Thread View (Middle, Flexible Width)

**Components:**

*Header:*
- Contact name + company (with link to /contacts/[id])
- Channel icon + label
- Subject (for email)
- Linked deal badge (with "Change" link to relink)
- Actions: Archive, Mute, Mark unread, Reply, ...more menu

*Message thread:*
- Vertical list of messages, oldest at top
- Each message:
  - Sender avatar + name + timestamp
  - Message body (rendered for email HTML, plain for IM channels)
  - Attachments (inline preview)
  - Outgoing messages aligned right (your messages)
  - Incoming aligned left (their messages)
- "Show quoted text" collapse for email replies
- Auto-mark read when thread opens

*Reply box at bottom:*
- Text editor (rich for email, plain for IM)
- Subject field (email only, auto-populated for replies)
- Attachments (V1.5)
- Two send modes:
  - **"Send"** — primary button
  - **"AI Draft"** — generates draft based on thread context, opens in editor for review
- Keyboard shortcuts: Cmd+Enter to send

**Behavior:**
- Open thread → marks conversation as read after 2s
- Reply via email → sent through user's connected SMTP (Gmail OAuth or app password)
- Reply via Slack → sent through Slack integration
- Reply via X/LinkedIn → not supported in v1 (extension-only inbound capture). Show "Reply on [platform] →" button that opens platform
- AI Draft: opens AI Draft Modal with generated content, user reviews + edits + sends
- Drafts: auto-saved every 30s, persisted server-side, retrievable on return

**API:**
- `GET /api/inbox/conversations/[id]/messages`
- `POST /api/inbox/conversations/[id]/reply` — sends reply via appropriate channel
- `POST /api/inbox/conversations/[id]/ai-draft` — AI generates draft
- `POST /api/inbox/conversations/[id]/mark-read`

### Section 3: Deal Context (Right, 320px)

**Purpose:** Show which deal this conversation belongs to + provide AI context.

**Components:**

*Linked Deal Card:*
- Deal name, value, stage, last activity
- "Open deal" button → /deals/[id]
- If no deal linked: "Not linked to a deal" + actions:
  - "Link to existing deal" (search/select)
  - "Create new deal from this contact"
  - "Ignore — not a sales conversation"

*AI Suggestions:*
- Heading: "AI Suggestions"
- 1-2 contextual suggestions:
  - "This sounds like a pricing objection — try acknowledging it directly"
  - "They mentioned a timeline — consider sending a 1-page summary today"
- Auto-generated when conversation opens (Sonnet 4.5)

*Quick Actions:*
- "Draft follow-up" (AI)
- "Create proposal from this conversation"
- "Schedule meeting" (opens calendar event creation)
- "Add note to deal"

**Behavior:**
- Linking conversation to deal triggers WebSocket update to deal page
- "Create proposal from this conversation" → New Proposal flow (Screen 15) pre-populated with conversation context
- "Schedule meeting" → calendar event modal with attendees pre-filled

**API:**
- `POST /api/inbox/conversations/[id]/link-deal` — { dealId }
- `POST /api/inbox/conversations/[id]/create-deal` — creates new deal from conv
- `POST /api/inbox/conversations/[id]/ignore` — marks as non-sales
- `POST /api/inbox/conversations/[id]/ai-suggestions`

## Channel-Specific Behaviors

**Email (Gmail IMAP/OAuth):**
- Sync polling every 60s (IMAP) or push (OAuth + IDLE)
- Reply sends via SMTP
- HTML rendering with sanitization
- Threading via Message-ID + References headers

**Slack:**
- Webhook subscription per workspace
- DMs and mentions captured
- Reply sends as DM via Slack API
- Channel context shown

**X (Twitter) DMs:**
- Captured via browser extension only (not API in v1)
- Read-only in app — reply opens X
- Polling on extension every 30s

**LinkedIn DMs:**
- Captured via browser extension only
- Read-only in app — reply opens LinkedIn
- Polling on extension every 60s

**Voice memos:**
- Recorded in app, transcribed via Deepgram
- Appear as "conversation" with single message (your transcript)
- Linked to deal via context detection

## Empty States

- No conversations: "Your inbox will fill up as we sync your channels. Make sure email is connected."
- No conversations in filter: "No [channel] conversations yet"
- No thread selected: "Select a conversation to view"
- No linked deal: "Not linked to a deal" + link options

## Loading States

- Conversation list: skeleton items
- Thread: skeleton messages
- AI suggestions: pulse animation

## Error States

- Failed to send reply: "Couldn't send — retry" with retry button
- Channel disconnected: banner "Slack integration disconnected — reconnect"
- Sync error: subtle "Last synced 12 minutes ago — may be stale"

## Mobile / PWA Adaptations

- Three-column collapses to single column with navigation:
  - Conversation list → tap conv → thread view → tap context icon → deal context
- Back button between views
- Reply box: full-width with sticky send button

## Real-time

- WebSocket subscription to user's inbox channel
- New messages slide in to list (with subtle sound, opt-in)
- Read state syncs across devices
- Typing indicators for team members in same thread (Team tier, V2)

## API Endpoints Summary

- `GET /api/inbox/conversations`
- `GET /api/inbox/conversations/[id]/messages`
- `POST /api/inbox/conversations/[id]/reply`
- `POST /api/inbox/conversations/[id]/ai-draft`
- `POST /api/inbox/conversations/[id]/ai-suggestions`
- `PATCH /api/inbox/conversations/[id]` — read/unread, archive
- `POST /api/inbox/conversations/[id]/link-deal`
- `POST /api/inbox/conversations/[id]/create-deal`
- `POST /api/inbox/conversations/[id]/ignore`
- `WS /api/ws/inbox`

## State Management

- Selected conversation ID in URL (`/inbox/[convId]`)
- Filter state in URL query params
- Draft state per conversation (localStorage + server backup)
- WebSocket subscription state

## Notes

- AI classification runs at sync time to mark which emails are sales-related
- Non-sales emails filtered out of inbox by default (toggle to show "All Email")
- "Snooze conversation" — temporarily hide, resurface later (V2)
- "Translate" button for non-English messages (V2)
- Keyboard navigation: J/K to move between conversations, Enter to open, R to reply
- Email signatures: auto-append user's signature on reply (configurable in Settings/Profile)
