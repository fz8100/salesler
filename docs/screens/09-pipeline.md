# Screen 13: Pipeline (Kanban)

**Route:** `/app/pipeline`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.2
**Type:** App (primary screen)

## Purpose

Visual deal management. Drag-and-drop kanban with multiple view modes. Primary working surface for active deals.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [Side Nav]    [Search] [Filters ▼] [Sort ▼] [Views] [+ Deal] │
│              ┌────────────────────────────────────────────┐  │
│              │ New (3)  Qualified(5) Proposal(2) ...     │  │
│              │ $45k    $98k         $34k                 │  │
│              │ ┌────┐  ┌────┐       ┌────┐               │  │
│              │ │Card│  │Card│       │Card│               │  │
│              │ └────┘  └────┘       └────┘               │  │
│              │ ┌────┐  ┌────┐                            │  │
│              │ │Card│  │Card│                            │  │
│              │ └────┘  └────┘                            │  │
│              │ ┌────┐                                    │  │
│              │ │Card│                                    │  │
│              │ └────┘                                    │  │
│              └────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Toolbar

**Components:**
- **Search bar** — searches deal names, company names, contact names
- **Filter dropdown** — multi-select filters:
  - Stage (multi-select)
  - Owner (Team tier: filter by who owns the deal)
  - Value range (min, max sliders)
  - Last activity (Today, This week, This month, Older than 7 days, Older than 30 days)
  - Tags
- **Sort dropdown** — single-select:
  - Last activity (default)
  - Created date
  - Value (high to low)
  - Days in stage
  - Close date
- **View toggle** — three buttons:
  - Kanban (default) — board view
  - List — vertical list
  - Table — full data table
- **"+ New Deal" button** — opens new deal modal

**Behavior:**
- Search: debounced 250ms, server-side search
- Filters: persistent in URL (`?stage=qualified&value_min=10000`)
- Active filter chips shown below toolbar with X to remove
- View preference persisted in user settings
- Sort applies to current view

**API:**
- `GET /api/deals?search=&stage=&...` — returns filtered/sorted deals

### Section 2: Kanban Board (Default View)

**Purpose:** Visual stage-based deal management.

**Components:**

*Columns (configurable, defaults):*
1. **New** — deals just detected/added
2. **Qualified** — confirmed worth pursuing
3. **Proposal** — proposal sent or in progress
4. **Negotiation** — terms being discussed
5. **Closed Won** — successfully closed
6. **Closed Lost** — lost or dropped

Each column header:
- Stage name (editable inline)
- Deal count
- Total value
- "+ Add deal" in column (creates deal in that stage)
- Column menu (3-dot): Rename stage, Reorder, Hide/Show

*Deal Cards:*
- Deal name (truncate if long)
- Company name
- Deal value (formatted: $12,500)
- Contact avatar(s)
- Days in current stage (e.g., "5d")
- Last activity timestamp ("Replied 2h ago")
- Attention indicator (red dot) if AI flagged
- Owner avatar (Team tier only)
- Compact view by default; hover reveals more

**Behavior:**
- Drag-and-drop cards between columns → updates stage, triggers WebSocket update for team members
- Click card → opens deal detail (Screen 14) in side panel
- Right-click card → context menu (Mark Won, Mark Lost, Edit, Delete, Snooze)
- Drag to "Closed Won"/"Closed Lost" → opens "What's the reason?" modal
- Empty columns: subtle "No deals here yet"
- Horizontal scroll when many stages (or wrap on narrow viewports)

**Performance:**
- Virtualize cards when >50 per column
- Animate transitions on drag (smooth 200ms)
- Optimistic UI updates (move card instantly, rollback on server error)

**API:**
- `GET /api/deals?view=kanban&filters=...`
- `PATCH /api/deals/[id]` — { stage: newStage } on drag
- `POST /api/deals/[id]/close` — { result: 'won'|'lost', reason?: string }

### Section 3: List View

**Purpose:** Compact vertical scroll for reading many deals.

**Components:**
- Vertical list, one row per deal
- Each row: deal name | company | value | stage badge | last activity | owner | actions menu
- Click row → opens deal detail
- Sortable column headers

### Section 4: Table View

**Purpose:** Spreadsheet-like power-user view.

**Components:**
- Full table with columns:
  - Deal Name | Company | Contact | Value | Stage | Created | Last Activity | Days in Stage | Owner | Tags | Actions
- Sortable column headers (click to sort)
- Bulk select with checkboxes
- Bulk actions toolbar appears when rows selected: Change stage, Change owner, Bulk delete, Export CSV
- Inline editing on click for: value, stage, close date

**Behavior:**
- Bulk actions: confirm before destructive operations
- Export CSV: triggers download with current filter/sort applied
- Pagination: 50 deals per page (or infinite scroll)

**API:**
- `POST /api/deals/bulk-update` — bulk stage/owner changes
- `POST /api/deals/bulk-delete` — bulk delete
- `GET /api/deals/export?format=csv` — CSV export

### Section 5: Deal Side Panel (When Card Selected)

When a card is clicked, slide in from right (or open as modal on mobile):

**Components:**
- Mini version of deal detail
- Key info: name, value, stage, contact
- Activity timeline (last 5 items)
- Quick actions: Draft follow-up, Add note, Create proposal
- "Open full deal" button → navigates to /app/deals/[id] (Screen 14)
- Close button

## Stage Management

**Default Stages:**
- New, Qualified, Proposal, Negotiation, Closed Won, Closed Lost

**Customization (Settings → Workspace):**
- Add/remove custom stages
- Reorder stages (drag in settings)
- Set stage colors
- Max stages: 10

**Special Stages:**
- "Closed Won" and "Closed Lost" are terminal (no more activity expected)
- Cannot be deleted, only renamed
- Affect win rate calculation

## Empty States

**No deals at all:**
- Hero illustration
- "Connect your email to auto-build your pipeline"
- CTA: "Connect Gmail" → /settings/integrations
- Alternative: "Add a deal manually"

**Filtered to no results:**
- "No deals match your filters"
- "Clear filters" button

## Loading States

- Initial load: skeleton columns and cards
- Drag-and-drop: optimistic update, undo on error
- Bulk actions: progress indicator

## Error States

- Failed to update: rollback card position, show toast "Couldn't update deal — try again"
- Sync errors: subtle banner "Some deals may be out of date — refresh"

## API Endpoints Summary

- `GET /api/deals?...`
- `GET /api/deals/[id]`
- `POST /api/deals` — create
- `PATCH /api/deals/[id]` — update (including stage)
- `DELETE /api/deals/[id]`
- `POST /api/deals/[id]/close` — mark won/lost
- `POST /api/deals/[id]/snooze`
- `POST /api/deals/bulk-update`
- `POST /api/deals/bulk-delete`
- `GET /api/deals/export?format=csv`
- `WS /api/ws/pipeline` — real-time updates for team members

## State Management

- Server state: deals list (cached, invalidated on mutation)
- Client state: selected card, active filters, sort, view mode
- URL state: filters, sort, view persisted in query params
- Optimistic updates for drag-and-drop

## Mobile / PWA Adaptations

- Kanban: horizontal scroll columns, smaller cards
- Or default to List view on mobile
- Drag-and-drop with long-press to initiate
- Side panel becomes full-screen modal

## Real-time

- WebSocket: team members see deal moves in real-time
- New deals from email sync appear with subtle animation
- Conflict resolution: last-write-wins (rare in solo, possible in Team tier)

## Accessibility

- Drag-and-drop: keyboard alternative (select card with Enter, arrow keys to move, Enter to drop)
- Screen reader announcements for stage changes
- High-contrast mode support

## Notes

- Track per-stage average duration → "deals get stuck in Proposal for avg 12 days" insights
- "Quick add deal" inline at top of each column (V2)
- Deal templates for common types (V2)
- Drag to specific position within column for prioritization (V2)
