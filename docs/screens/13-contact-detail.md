# Screen 13: Contact Detail

**Route:** `/contacts/[id]`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.6
**Type:** App (detail screen)

## Purpose

Complete view of a single contact (person or company): all interactions, deals, proposals, files. Acts as a relationship history page.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [← Back]                                                     │
│ ┌────────────────────────────────────────────────────────┐  │
│ │ CONTACT HEADER                                         │  │
│ │ Avatar │ Name, Role │ Company │ Quick Actions          │  │
│ └────────────────────────────────────────────────────────┘  │
│ ┌──────────────────────────────┬─────────────────────────┐  │
│ │ TABS: Activity | Deals |     │ DETAILS SIDEBAR         │  │
│ │       Proposals | Notes      │                         │  │
│ │                              │ Contact info            │  │
│ │ [Tab content]                │ Tags                    │  │
│ │                              │ Related contacts        │  │
│ │                              │ (same company)          │  │
│ │                              │                         │  │
│ │                              │                         │  │
│ └──────────────────────────────┴─────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Contact Header

**Components:**
- Back link (returns to previous page)
- Avatar (large, with initials fallback)
- Name (editable inline)
- Role/Title (editable, optional)
- Company name (clickable → company detail)
- Quick action buttons:
  - **Send Email** — opens compose with contact pre-filled
  - **Schedule Meeting** — opens calendar event modal
  - **Add to Deal** — link to existing or create new
  - **Add Note** — quick note modal
- 3-dot menu: Edit details, Merge with another, Delete

**Behavior:**
- Inline edits auto-save on blur
- Send email opens inbox compose
- Schedule meeting prefills attendees

### Section 2: Tabs Navigation

Tabs above main content area:

- **Activity** (default) — all interactions
- **Deals** — open + closed deals with this contact
- **Proposals** — proposals sent to this contact
- **Notes** — pinned notes about this contact
- **Files** — attachments and shared files

### Section 3: Activity Tab

**Components:**
- Chronological feed of all interactions
- Channel filter chips (top): All | Email | Slack | X | LinkedIn | Voice | Meetings
- Each event:
  - Channel icon
  - Timestamp
  - Description / preview
  - Expandable for full content
  - Linked deal indicator (if associated with a deal)

**Behavior:**
- Same event types as Deal Detail timeline (Screen 10)
- Click event to expand or open in side panel
- Date dividers for grouping
- Infinite scroll for old activity

**API:**
- `GET /api/contacts/[id]/activity?cursor=&filter=`

### Section 4: Deals Tab

**Components:**
- Section heading: "Deals (N total)"
- Filter chips: All | Open | Won | Lost
- List/cards of deals:
  - Deal name
  - Stage badge
  - Value
  - Created date
  - Last activity
  - Owner (Team tier)
- "+ Create Deal with [Name]" button

**Behavior:**
- Click deal → /deals/[id] (Screen 10)
- "+ Create Deal" → new deal modal with contact pre-filled
- Sort by: Value, Created, Stage

**API:**
- `GET /api/contacts/[id]/deals`

### Section 5: Proposals Tab

**Components:**
- List of proposals sent to or associated with this contact:
  - Title
  - Status badge (Draft / Sent / Viewed / Accepted / Rejected)
  - Value
  - Sent date
  - View count
- "+ Create Proposal" button

**Behavior:**
- Click proposal → /proposals/[id] editor
- "+ Create Proposal" → new proposal flow pre-linked

**API:**
- `GET /api/contacts/[id]/proposals`

### Section 6: Notes Tab

**Components:**
- Free-form notes about this contact
- Different from deal notes — context about the person/company
- Rich text editor
- Pinned and version-controlled (V2)

**Behavior:**
- Auto-save on blur
- Notes persist across deals (durable contact context)

**API:**
- `PATCH /api/contacts/[id]/notes`

### Section 7: Files Tab

**Components:**
- All files associated with this contact:
  - Email attachments
  - Files from voice memos
  - Manual uploads (V2)
- Filter by type, sort by date
- Each: filename, source, date, size, preview/download

**API:**
- `GET /api/contacts/[id]/files`

### Section 8: Details Sidebar (Right Column)

**Components:**

*Contact Info Card:*
- Primary email (click to copy)
- Additional emails (V1.5)
- Phone (click to call/copy)
- LinkedIn URL (opens in new tab)
- X/Twitter handle
- Time zone (inferred from email + manual override)
- Source: how this contact entered the system (email sync, manual, etc.)

*Company Info (for person contacts):*
- Company name + link to company view
- Industry
- Website (clickable)
- Other contacts at same company (clickable list)

*Tags:*
- Tag chips with X to remove
- "+ Add tag" input (autocomplete from existing)

*Custom Fields (V2):*
- Workspace-defined custom fields

*Engagement Summary:*
- Total interactions count
- First contact date
- Last contact date
- Most-used channel
- AI personality summary (V2): "This contact prefers concise emails, often replies in the evening"

### Section 9: Company Detail Variant

If contact is a Company (rather than Person), the layout adjusts:

**Header:**
- Company logo + name + industry + website

**Tabs:**
- Overview (replaces Activity)
- People (list of contacts at this company)
- Deals (across all contacts at company)
- Proposals
- Notes
- Files

**Sidebar:**
- Industry
- Size estimate
- Website
- Description
- Aggregate engagement stats

## Empty States

- No activity: "No interactions yet"
- No deals: "No deals with this contact yet" + create button
- No proposals: "No proposals sent yet" + create button
- No notes: "Add notes about this contact"
- No files: "Files will appear as conversations include attachments"

## Loading States

- Header skeleton
- Tab content skeleton per active tab
- Sidebar progressive load

## Error States

- Failed inline edit: revert + toast
- Failed delete: confirmation required if contact has deals

## API Endpoints Summary

- `GET /api/contacts/[id]`
- `PATCH /api/contacts/[id]`
- `DELETE /api/contacts/[id]`
- `GET /api/contacts/[id]/activity`
- `GET /api/contacts/[id]/deals`
- `GET /api/contacts/[id]/proposals`
- `GET /api/contacts/[id]/files`
- `PATCH /api/contacts/[id]/notes`
- `POST /api/contacts/[id]/tags`
- `POST /api/contacts/merge` — merge two contacts (V1.5)
- `WS /api/ws/contacts/[id]` — real-time updates

## State Management

- Active tab in URL (?tab=activity|deals|...)
- Contact data cached
- Sidebar persistent during tab switches

## Mobile / PWA Adaptations

- Header collapses to compact
- Tabs become horizontal scroll
- Sidebar moves to top (collapsed by default, expandable)
- Quick action buttons in floating bottom bar

## Real-time

- New activity appears live via WebSocket
- Tag/edit changes sync across team

## Notes

- "Merge contact" flow: combines two contacts (handles duplicate emails)
- "Block" feature (V2): prevents future emails from creating activity
- "Last enriched" timestamp: refresh contact info from LinkedIn/Clearbit (V2)
- "Suggest related contacts": same domain, mentioned together (V2)
- Performance: lazy-load tab content, don't fetch all on mount
