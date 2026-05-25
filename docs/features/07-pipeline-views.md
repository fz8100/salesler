# Feature: Pipeline Views (Kanban, List, Table)

**Category:** Pipeline
**Tier availability:** All tiers
**Status:** v1
**Build sprint:** Sprint 2
**Related screens:** Screen 09 (Pipeline)
**Dependencies:** Auto-Built Pipeline, Custom Pipeline Stages, Real-time WebSocket

---

## Overview

Three views over the same deals dataset: Kanban (default, drag-drop), List (compact), Table (power user with bulk operations). All with search, filters, sort, and real-time updates.

## Goals

- **User:** Find any deal in <5 seconds; visualize pipeline health at a glance
- **Differentiation:** Three views without forcing one (vs Folk = list-first, Pipedrive = kanban-first)

## User Stories

- As a user, I want to drag deals between stages to update them
- As a power user, I want a spreadsheet-like view for bulk operations
- As a user, I want filters to persist in URL so I can share/bookmark views
- As a team member, I want to see real-time updates when teammates change deals

## Detailed Behavior

### View Switcher
- Toggle in toolbar: Kanban (default) | List | Table
- View preference persists per user
- URL param `?view=kanban|list|table`

### Kanban View
- Columns = pipeline stages (configurable via Feature 09)
- Each column shows: stage name, deal count, total value
- Deal cards within columns: name, company, value, last activity, days in stage
- Drag-and-drop between columns updates stage
- Optimistic UI: card moves instantly, rolls back on server error
- Right-click context menu: Mark Won, Mark Lost, Edit, Delete

### List View
- Vertical compact rows: name | company | value | stage | last activity | actions
- Sortable column headers
- Click row → opens deal detail (Screen 10)

### Table View
- Spreadsheet-like, all columns visible
- Multi-column sort
- Bulk select with checkboxes
- Bulk actions toolbar appears when rows selected
- Inline editing on click (value, close date, stage)
- Pagination: 50/page

### Search & Filters
- Search: debounced 250ms, server-side, full-text on deal name + company + contact
- Filter dropdown: stage (multi), owner, value range, last activity, tags
- Active filter chips below toolbar with X
- Filter state in URL: `?stage=qualified,proposal&value_min=10000`

### Real-time
- WebSocket subscribed on page mount
- Team members see deal moves live
- Conflict resolution: last-write-wins
- New deals from sync slide in with animation

## Acceptance Criteria

### Kanban
- [ ] All workspace stages rendered as columns
- [ ] Cards sorted within column by `lastActivityAt DESC`
- [ ] Drag to other column → PATCH /api/deals/[id] with new stage
- [ ] Optimistic update: card moves before server confirms
- [ ] Rollback on failure: card returns to original column + toast error
- [ ] Drag to "Closed Won" / "Closed Lost" opens reason modal
- [ ] Column scroll horizontally if >5 stages on narrow viewport
- [ ] Empty column shows subtle message

### List
- [ ] Identical data to Kanban, vertical layout
- [ ] Column headers click → sort by that column
- [ ] Sort direction indicator visible
- [ ] Click row → /deals/[id]

### Table
- [ ] All columns visible (no horizontal scroll on desktop)
- [ ] Bulk select checkbox in header (select all visible)
- [ ] Bulk actions: change stage, change owner, delete, export CSV
- [ ] Inline edit on cell click → save on blur
- [ ] Pagination controls (Previous/Next)

### Search & Filters
- [ ] Search input debounced; results update within 500ms
- [ ] Filters apply server-side
- [ ] URL updates with current filter state
- [ ] Browser back/forward navigates filter history
- [ ] "Clear filters" link visible when filters active

### Real-time
- [ ] WebSocket subscribed on mount, unsubscribed on unmount
- [ ] Deal stage change from teammate reflected within 2s
- [ ] New deal from email sync appears in correct column
- [ ] Subtle animation on real-time updates

### Performance
- [ ] Render 100 deals across columns in <500ms
- [ ] Virtualize column contents when >50 cards
- [ ] Drag interaction smooth at 60fps
- [ ] Search results visible within 500ms

## API Contracts

```
GET /api/deals?view=&stage=&search=&sort=&cursor=&owner=&value_min=&value_max=
Response: {
  deals: [{ id, name, company, contact, value, stage, lastActivityAt, owner, tags, daysInStage }],
  cursor: string | null,
  stages: [{ id, name, color, count, totalValue }]  // for kanban headers
}

PATCH /api/deals/[id]
Request:  { stage?, value?, ownerId?, closeDate? }
Response: { deal }

POST /api/deals/[id]/close
Request:  { result: 'won' | 'lost', reason? }
Response: { deal }

POST /api/deals/bulk-update
Request:  { dealIds: [...], updates: { stage?, ownerId? } }
Response: { updated: count }

POST /api/deals/bulk-delete
Request:  { dealIds: [...] }
Response: { deleted: count }

GET /api/deals/export?format=csv&filters=...
Response: text/csv file

WS /api/ws/pipeline
Messages:
  { type: 'deal_updated', deal }
  { type: 'deal_created', deal }
  { type: 'deal_deleted', dealId }
  { type: 'deal_moved', dealId, fromStage, toStage, byUser }
```

## Data Model

(Deal model defined in Feature 06)

Additional indexes needed:
```
GSI: PK=WORKSPACE#[id], SK=DEAL_BY_STAGE#[stage]#[lastActivityAt]
GSI: PK=WORKSPACE#[id], SK=DEAL_BY_OWNER#[ownerId]#[lastActivityAt]
GSI: PK=WORKSPACE#[id], SK=DEAL_BY_VALUE#[value]  (for value sorting)
```

## Edge Cases

- **User drags deal to non-allowed stage:** Validation server-side, rollback if rejected
- **Bulk select 1000+ deals:** Cap bulk operations at 100; show "select all matching filter" with explicit confirmation
- **Search query matches 0 deals:** Empty state with "Clear filters" CTA
- **Drag conflict (two users move same deal simultaneously):** Last write wins; loser sees toast "Deal was updated by [User]"
- **Custom stage deleted while deals are in it:** Server-side validation blocks deletion (handled in Feature 09)
- **Closed Won/Lost stages:** Cards display value but don't count in "open pipeline value"

## Testing Steps

### Test 1: Drag Between Stages
1. Open Kanban view with 10 deals across stages
2. Drag deal from "New" to "Qualified"
3. Verify: card moves visually (optimistic)
4. Verify: API call succeeds, persistence confirmed
5. Reload page → still in Qualified

### Test 2: Search
1. Type "acme" in search bar
2. Verify: results filter within 500ms
3. Verify: URL updates with ?search=acme
4. Share URL with another tab → same results

### Test 3: Bulk Actions
1. Switch to Table view
2. Check 5 deals
3. Click "Change Stage" in bulk toolbar
4. Select "Proposal"
5. Verify: all 5 deals updated to Proposal stage

### Test 4: Real-time Update
1. Two users in same workspace, both viewing Pipeline
2. User A drags deal to new stage
3. Verify: User B sees deal move within 2s

### Test 5: Filter Persistence
1. Apply filters: stage=qualified, value>10000
2. Note URL params
3. Refresh page
4. Verify: filters still applied, same results

### Test 6: Closed Won Flow
1. Drag deal to "Closed Won"
2. Verify: reason modal appears
3. Enter reason, confirm
4. Verify: deal status = 'won', removed from open pipeline value

## Performance Targets

- View render: <500ms for 100 deals
- Drag latency: <100ms perceived
- Search response: <500ms server roundtrip
- Real-time update latency: <2s
- Bulk action (50 deals): <2s

## Out of Scope (v2+)

- Custom views (saved filters with names) — v2
- Per-column sort orders (drag deals manually within stage) — v2
- "Group by owner" or "Group by company" — v2
- Forecasting columns (weighted by stage probability) — v2
- Color-coding deals by tag/owner/age — v2
- Bulk email from selected deals — v2

## Notes

- **Kanban as default chosen** based on user research: founders prefer visual; sales teams prefer list. We optimize for founder.
- **react-beautiful-dnd or @dnd-kit:** prefer @dnd-kit (more performant, better TypeScript)
- **Virtualization:** use react-virtual or similar when >50 cards per column
- **Optimistic UI is critical:** without it, drag feels laggy. Server confirmation is async.
- **Reuse from Opsler:** any existing list/table virtualization patterns
