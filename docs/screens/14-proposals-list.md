# Screen 14: Proposals List

**Route:** `/proposals`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.7
**Type:** App (primary screen)

## Purpose

Manage all proposals across deals. Status tracking, search, quick actions. Differentiator surface — proposals are a key product wedge.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [Side Nav]  PROPOSALS                                        │
│             [All|Draft|Sent|Viewed|Accepted|Rejected]        │
│             [Search] [Sort ▼]               [+ New Proposal] │
│             ┌────────────────────────────────────────────┐  │
│             │ ┌──────────────────────────────────────┐   │  │
│             │ │ Q3 Marketing Services                 │   │  │
│             │ │ Acme Corp • $12,500 • Sent 2 days ago │   │  │
│             │ │ ● Viewed 3x • Last: 1 hour ago        │   │  │
│             │ └──────────────────────────────────────┘   │  │
│             │ ┌──────────────────────────────────────┐   │  │
│             │ │ Website Redesign Proposal             │   │  │
│             │ │ Anvil Industries • $25,000 • Draft   │   │  │
│             │ └──────────────────────────────────────┘   │  │
│             │ ...                                          │  │
│             └────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Status Filter Chips

**Components:**
- Horizontal chips at top:
  - All (default)
  - Draft (with count)
  - Sent (with count)
  - Viewed (with count) — sent and viewed at least once
  - Accepted (with count)
  - Rejected (with count)
- Active chip highlighted
- Count badges update in real-time

**Behavior:**
- Click chip → filters list
- Filter state in URL (?status=sent)
- "Viewed" is a subset of "Sent" but treated as its own status for tracking engagement

### Section 2: Toolbar

**Components:**
- Search bar — searches proposal title, customer name
- Sort dropdown:
  - Most recent (default)
  - Last activity (any view event)
  - Highest value
  - Oldest
- Filter dropdown (additional):
  - By owner (Team tier)
  - By deal
  - By customer
  - Date range
- "+ New Proposal" button — primary CTA

**Behavior:**
- Search debounced 250ms
- New Proposal → opens new proposal flow (Screen 15)

### Section 3: Proposals List

Card-based or table-based list. Recommended: card-based for visual clarity.

**Each Proposal Card:**

*Top row:*
- Proposal title (large)
- Status badge (color-coded)
- Value (formatted)
- 3-dot actions menu

*Middle row:*
- Customer name (with link to contact)
- Deal name (with link to deal)
- Created date
- Sent date (if applicable)

*Bottom row (engagement):*
- Views count + last viewed timestamp
- Time spent on proposal (avg)
- "View link copied" indicator if applicable
- Quick actions: Open, Get share link, Resend

**Status Colors:**
- Draft: gray
- Sent: blue
- Viewed: yellow/amber
- Accepted: green
- Rejected: red

**Actions Menu per Proposal:**
- Open / Edit
- Get shareable link
- Duplicate
- Mark as Accepted (manual override)
- Mark as Rejected (manual override)
- Archive
- Delete (with confirmation)

**Behavior:**
- Click card → /proposals/[id] (Screen 16 - editor)
- Drag-drop reorder (V2 — for prioritization)
- Real-time: new view events appear with subtle animation

**API:**
- `GET /api/proposals?status=&search=&sort=&cursor=`
- `POST /api/proposals/[id]/duplicate`
- `POST /api/proposals/[id]/get-link` — returns share URL
- `DELETE /api/proposals/[id]`
- `PATCH /api/proposals/[id]` — manual status override

### Section 4: Empty States

**No proposals at all:**
- Hero: "Create your first proposal in 90 seconds"
- 3 template preview cards: Service / Project / Retainer
- Click template → starts new proposal with that template
- Or "Start from scratch" link

**No proposals in current filter:**
- "No [Status] proposals" + clear filter link

**Search no results:**
- "No proposals match '[query]'"

### Section 5: Stats Banner (Optional, Top)

Above the list, small stats summary:

**Components:**
- Total proposals sent (this month)
- Total value pending (sent + viewed, not accepted/rejected)
- Acceptance rate (accepted / total decided)
- Avg time-to-acceptance

**Behavior:**
- Auto-update in real-time
- Click stat → filtered/grouped view

## Loading States

- Initial: skeleton cards
- Search: subtle spinner

## Error States

- Failed delete: toast with retry
- Failed duplicate: toast

## API Endpoints

- `GET /api/proposals` — list with filters
- `POST /api/proposals/[id]/duplicate`
- `POST /api/proposals/[id]/get-link` — returns `https://yourapp.com/p/[token]`
- `DELETE /api/proposals/[id]`
- `PATCH /api/proposals/[id]`
- `GET /api/proposals/stats` — summary stats
- `WS /api/ws/proposals` — real-time updates (new views, accepts)

## State Management

- Filter/sort/search in URL
- Real-time view events update list inline

## Mobile / PWA Adaptations

- Cards full-width
- Filter chips horizontal scroll
- Sort/filter behind icon button → bottom sheet
- Floating "+" FAB for new proposal

## Real-time

- Proposal viewed event → updates view count + last viewed on relevant card
- Subtle animation when status changes (Sent → Viewed)
- Sound (opt-in) for proposal accepted

## Tier Gating

- Free tier: 3 proposals/month, basic templates, no e-signature
- Solo: 25/month, all features
- Pro: 100/month
- Team: Unlimited
- When user hits limit: list shows upgrade prompt at top

**Components for limit display:**
- "You've used 24 of 25 proposals this month"
- Progress bar
- "Upgrade for unlimited" → /settings/billing

## Notes

- "Send reminder" action on Sent/Viewed proposals (sends nudge email to customer)
- "Compare similar accepted proposals" (V2)
- Bulk actions: bulk archive, bulk send (use carefully)
- Proposal analytics drill-down (V2): time spent per section, scroll heatmap
- Templates can be customized per workspace (V2)
- Quick filter "Needs follow-up" — viewed but no response in 5+ days
