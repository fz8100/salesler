# Feature 30: Search & Filters

## Overview

Cross-app search and filter UX. Global search bar (CMD+K) for jumping between entities; filter panels on list pages (deals, contacts, proposals, inbox); saved views for repeated filter combinations. Powered by DynamoDB queries (v1) with planned migration to OpenSearch (v2) for full-text and fuzzy matching.

## Goals

- **Primary:** Find any entity (deal, contact, proposal, email) in <3 seconds
- **Secondary:** Filter list pages to narrow focus (e.g., "deals at risk this week")
- **Tertiary:** Save filter combinations as reusable views

## User Stories

**As a user:**
- I want to press CMD+K and type "Acme" to jump to that deal
- I want to filter pipeline to show only deals over $10K closing this month
- I want to find all emails from a specific person across all deals
- I want to save my "high-priority deals" filter as a view I return to daily
- I want autocomplete suggestions as I type

## Detailed Behavior

### Global Search (CMD+K)

**Trigger:** CMD+K (Mac) / CTRL+K (Windows/Linux) anywhere in app, or click search icon in header.

**Modal opens center of screen:**
- Search input (auto-focused)
- Recent items (last 5 viewed entities)
- Suggested actions (e.g., "Create new deal")
- Results section (appears as user types)

**As user types (debounced 200ms):**
- Query backend search API
- Show results grouped by type:
  - **Deals:** name, company, stage, value
  - **Contacts:** name, email, company
  - **Proposals:** name, deal, status
  - **Emails:** subject, sender, date
- Max 5 per group, "See all" link expands
- Click result → navigate to entity, close modal
- Arrow keys to navigate, Enter to open

**Empty state:**
- Show recent items
- Quick actions: New Deal, New Contact, New Proposal, Voice Memo

**Search scope:**
- Within current workspace only
- All entities user has access to
- Includes notes, emails (subject only), proposal section titles

### Filter Panels (Per List Page)

**Pipeline filters:**
- Stage (multi-select)
- Owner (multi-select)
- Value range (min/max)
- Close date range
- Source (manual / auto-imported / chrome extension / etc.)
- Tags (multi-select)
- Last activity (last 7d / 30d / 90d / never)
- Health (slipping / on-track / closing soon)

**Inbox filters:**
- Status (unread / read / done)
- Category (interested / not interested / question / etc.)
- Sender
- Has attachment
- Date range
- Has unsanswered question (AI-detected)

**Contacts filters:**
- Company
- Has open deal (yes / no)
- Last contacted (date range)
- Source (gmail / chrome / manual / import)
- Tags

**Proposals filters:**
- Status (draft / sent / viewed / signed / expired)
- Value range
- Recipient
- Sent date range
- Template used

### Filter UX

**Filter chip bar at top of list page:**
- "+ Add filter" button → dropdown of filterable fields
- Selected filter shows as chip: "Stage: Discovery, Proposal" with X to remove
- "Clear all" link when any filter active
- URL reflects filters (shareable, bookmarkable): `/pipeline?stage=discovery,proposal&value_min=10000`

**Filter UI patterns by type:**
- **Multi-select:** dropdown with checkboxes, search within
- **Range (value, date):** two inputs with slider visual
- **Boolean:** toggle
- **Text contains:** input with "X matches found" preview

**Apply/Clear behavior:**
- Filters apply immediately (no Apply button needed)
- Debounced 300ms for inputs

### Saved Views

**Create a view:**
- Set up filters as desired
- Click "Save as view" → modal: name + description (optional)
- Optionally: pin to sidebar (max 5 pinned per page)
- Optionally: share with workspace (visible to other members)

**Switching views:**
- View selector at top of page: "All deals ▾"
- Dropdown shows saved views (own + workspace-shared)
- Default view per page: "All [entity]"

**Default views (system-provided):**
- Pipeline: "All deals" / "Closing this month" / "At risk" / "My deals"
- Inbox: "All" / "Unread" / "Needs reply" / "From hot leads"
- Contacts: "All contacts" / "Open deals" / "Recently added"
- Proposals: "All" / "Sent" / "Viewed but not signed" / "Drafts"

### Search & Filter Backend (v1)

**v1 = DynamoDB scans + filters.** Not ideal but acceptable for small datasets (<10K entities per workspace).

**Strategy:**
- Each entity has GSI on common filter fields (stage, status, etc.)
- For complex filters: scan with filter expressions (acceptable up to ~5K items)
- For global search: scan with `contains()` on indexed text fields (slow but works for v1)
- Caching: client-side cache results for 30 seconds

**v2 plan: OpenSearch**
- Index entities on every write (via DDB Streams → Lambda → OpenSearch)
- Full-text search with relevance scoring
- Fuzzy matching (typo tolerance)
- Aggregations for analytics
- Migration: dual-write during transition

### Search Indexing (v1)

**Searchable fields stored as denormalized lowercase strings:**
- Deal: `_search` = "{name} {companyName} {contactName}".toLowerCase()
- Contact: `_search` = "{firstName} {lastName} {email} {company}".toLowerCase()
- Proposal: `_search` = "{name} {dealName} {recipientName}".toLowerCase()
- Email: `_search` = "{subject} {fromName} {fromEmail}".toLowerCase()

**Query:**
- Split query into tokens: "acme corp" → ["acme", "corp"]
- DDB FilterExpression: `contains(_search, :tok1) AND contains(_search, :tok2)`
- Limit 100, sort by recency

**Edge:** for very small datasets (<100 entities), do client-side filtering (faster, no network).

## Acceptance Criteria

### Global Search (CMD+K)
- [ ] CMD+K opens modal anywhere in app
- [ ] CTRL+K works on Windows/Linux
- [ ] Modal centered, input auto-focused
- [ ] Empty state shows recent items + quick actions
- [ ] Typing triggers search after 200ms debounce
- [ ] Results grouped by entity type
- [ ] Max 5 per group, "See all" expands
- [ ] Arrow keys navigate, Enter opens
- [ ] ESC closes modal
- [ ] Results appear within 500ms

### Filter Panels
- [ ] "+ Add filter" button shows available fields
- [ ] Each filter type has appropriate UI
- [ ] Filters apply immediately (no submit button)
- [ ] Filter chips visible above list
- [ ] "Clear all" button works
- [ ] URL reflects active filters (shareable)
- [ ] Browser back/forward respects filter changes
- [ ] Filter count shown: "Showing 12 of 45 deals"

### Saved Views
- [ ] "Save as view" creates new saved view
- [ ] View selector dropdown shows own + workspace views
- [ ] Pinning to sidebar works (max 5)
- [ ] Default views always present (cannot delete)
- [ ] Editing a saved view updates definition
- [ ] Deleting view confirms first
- [ ] Workspace-shared views visible to all members
- [ ] Switching view applies filters instantly

### Performance
- [ ] Search results within 500ms for workspace <1000 entities
- [ ] Filter application within 200ms
- [ ] Saved views load within 100ms
- [ ] Search debounce prevents excessive API calls

### Edge Cases
- [ ] Empty search query: no results shown (just recent)
- [ ] No results: friendly empty state with "Did you mean...?" (v1.5)
- [ ] Filter with no matches: "No deals match these filters. [Clear filters]"
- [ ] Saved view with deleted entity reference: gracefully omits
- [ ] Filter URL params malformed: defaults applied, error toast

## API Contracts

### GET /api/search
Global search
```json
Query params:
- q: string (required)
- types: string[] (deal, contact, proposal, email — default all)
- limit: number per type (default 5, max 20)

Response 200:
{
  "results": {
    "deals": [
      {
        "id": "deal_abc",
        "name": "Acme Corp Q2",
        "company": "Acme Corp",
        "stage": "Proposal",
        "value": 25000,
        "highlight": "<mark>Acme</mark> Corp Q2"
      }
    ],
    "contacts": [
      {
        "id": "ctc_xyz",
        "name": "John Smith",
        "email": "john@acme.com",
        "company": "Acme Corp"
      }
    ],
    "proposals": [...],
    "emails": [...]
  },
  "totalCounts": {
    "deals": 3,
    "contacts": 1,
    "proposals": 0,
    "emails": 12
  }
}
```

### GET /api/deals (with filters)
```json
Query params:
- stage: comma-separated
- ownerId: comma-separated
- minValue: number
- maxValue: number
- closeDateFrom: ISO date
- closeDateTo: ISO date
- source: comma-separated
- tags: comma-separated
- lastActivity: 7d | 30d | 90d | never
- health: slipping | on_track | closing_soon
- view: viewId (loads saved view filters)
- limit: number (default 50)
- cursor: string

Response 200:
{
  "deals": [...],
  "totalCount": 47,
  "filterCounts": {
    "stage": { "Discovery": 12, "Proposal": 8, ... },
    "health": { "slipping": 5, "on_track": 30, ... }
  },
  "nextCursor": "..."
}
```

### GET /api/views
List saved views for current page
```json
Query params:
- page: pipeline | inbox | contacts | proposals

Response 200:
{
  "views": [
    {
      "id": "view_abc",
      "name": "Closing this month",
      "description": "Deals expected to close before month end",
      "filters": { ... },
      "ownerId": "usr_123",
      "ownerName": "John",
      "shared": true,
      "pinned": true,
      "isSystem": false,
      "createdAt": "..."
    }
  ]
}
```

### POST /api/views
Create saved view
```json
Request:
{
  "page": "pipeline",
  "name": "High-priority deals",
  "description": "string, optional",
  "filters": {
    "stage": ["proposal", "negotiation"],
    "minValue": 10000
  },
  "shared": false,
  "pinned": true
}

Response 201:
{
  "id": "view_xyz",
  ...
}
```

### PATCH /api/views/:id
Update view (filter definition, name, etc.)

### DELETE /api/views/:id
Delete view (owner only, unless workspace admin)

## Data Model (DynamoDB Single-Table)

**Saved View:**
- PK: `WS#<workspaceId>`
- SK: `VIEW#<page>#<viewId>`
- Attributes: `name`, `description`, `filters` (JSON), `ownerId`, `shared`, `pinned`, `pinOrder`, `createdAt`, `updatedAt`
- GSI10: PK `USER#<userId>`, SK `VIEW#<viewId>` (user's own views)

**Search Index (denormalized on entities):**
- Each entity has `_search` attribute (lowercase concatenated text)
- Stored in same record (not separate index in v1)

**Recent Items (per user):**
- PK: `USER#<userId>`
- SK: `RECENT_ITEMS`
- Attributes: `items` (List of {type, id, viewedAt}), max 50 items
- Updated on each entity view

## Query Patterns

### Global Search Implementation (v1)

```typescript
async function search(workspaceId: string, query: string, types: string[]) {
  const tokens = query.toLowerCase().split(/\s+/).filter(t => t.length > 1);
  if (tokens.length === 0) return { results: {} };
  
  const results = {};
  
  for (const type of types) {
    const entityResults = await ddb.send(new ScanCommand({
      TableName: process.env.MAIN_TABLE,
      FilterExpression: 
        'workspaceId = :ws AND entityType = :type AND ' +
        tokens.map((_, i) => `contains(#search, :tok${i})`).join(' AND '),
      ExpressionAttributeNames: { '#search': '_search' },
      ExpressionAttributeValues: {
        ':ws': workspaceId,
        ':type': type,
        ...Object.fromEntries(tokens.map((tok, i) => [`:tok${i}`, tok]))
      },
      Limit: 5
    }));
    results[type] = entityResults.Items;
  }
  
  return { results };
}
```

**Optimization:** Cache search results client-side for 30 seconds (debounced typing).

### Filter Implementation

```typescript
async function filterDeals(workspaceId: string, filters: Filters) {
  const filterExpressions = [];
  const expressionAttributeValues = { ':ws': workspaceId };
  
  if (filters.stage?.length) {
    filterExpressions.push(`stage IN (${filters.stage.map((_, i) => `:stage${i}`).join(',')})`);
    filters.stage.forEach((s, i) => { expressionAttributeValues[`:stage${i}`] = s; });
  }
  
  if (filters.minValue !== undefined) {
    filterExpressions.push('value >= :minValue');
    expressionAttributeValues[':minValue'] = filters.minValue;
  }
  
  // ... build other filters
  
  return ddb.send(new QueryCommand({
    TableName: process.env.MAIN_TABLE,
    KeyConditionExpression: 'PK = :ws AND begins_with(SK, "DEAL#")',
    FilterExpression: filterExpressions.join(' AND '),
    ExpressionAttributeValues: expressionAttributeValues,
    Limit: 50
  }));
}
```

## Edge Cases

**1. Empty query:** Return recent items only, no API call.

**2. Special characters:** Strip from query to avoid DDB syntax issues. Allow alphanumeric + space + common punctuation.

**3. Very large workspaces (>5K entities):** Filter performance degrades.
- Show warning: "Consider narrowing search"
- Backend timeout: 5 seconds, return partial results
- v2: migrate to OpenSearch

**4. Saved view with deleted entity (e.g., owner removed):**
- Show "Filter references deleted user. [Edit view]"
- Don't crash; filter applied with remaining valid criteria

**5. Search highlighting:**
- v1: simple substring match, wrap with `<mark>` tag client-side
- v2: server-side highlighting with proper boundaries

**6. URL filter parameters:**
- Validate on page load
- Invalid values: drop with warning toast
- Don't 500

**7. Concurrent filter changes:**
- Debounce: only most recent request hits server
- Cancel in-flight requests when filters change

**8. View shared but creator left workspace:**
- View remains; ownerName shows "Former member"
- Can be edited/deleted by any Owner

## Testing Steps

### Happy Path: Global Search
1. Press CMD+K
2. ✅ Modal opens, input focused
3. Type "acme"
4. ✅ Results appear within 500ms grouped by type
5. Arrow down to highlight first result
6. Press Enter
7. ✅ Navigates to deal detail, modal closes

### Happy Path: Filter Pipeline
1. Go to /pipeline
2. Click "+ Add filter" → "Value"
3. Set min 10000, max 50000
4. ✅ Deals filtered immediately
5. Filter chip visible: "Value: $10K-$50K"
6. URL updates: `/pipeline?value_min=10000&value_max=50000`
7. Refresh page
8. ✅ Filter persists from URL

### Happy Path: Save View
1. Apply filters: stage = "Proposal", min value = 25000
2. Click "Save as view"
3. Name: "Big proposals"
4. Save
5. ✅ View appears in selector dropdown
6. Pin to sidebar
7. ✅ View appears in sidebar with deal count badge

### Edge: No Results
1. Search "zzzzz" (no matches)
2. ✅ Empty state: "No results for 'zzzzz'"
3. Suggestion: "Try searching for a name, email, or company"

### Edge: Slow Search (>2000 entities)
1. Workspace with 5000+ deals
2. Search query
3. ✅ Loading spinner shows during search
4. Results return within 2 seconds
5. If >5s: timeout error, "Try a more specific query"

### Edge: Filter URL
1. Visit `/pipeline?stage=foo` (invalid stage)
2. ✅ Toast: "Filter 'stage=foo' not applied (invalid)"
3. Page loads without that filter

### Edge: Shared View
1. Owner A saves view as "Shared"
2. Owner B logs in
3. ✅ View visible in Owner B's selector
4. Owner B applies view → filters applied
5. Owner B cannot edit (just owner can)

## Performance Targets

- **Global search response:** <500ms p95 (for <2000 entities)
- **Filter application:** <200ms p95
- **Saved view load:** <100ms p95
- **CMD+K modal open:** <50ms (instant)
- **Type-to-result latency:** <700ms (200ms debounce + 500ms query)

## Out of Scope (v2+)

- Full-text search across email bodies — v2 (OpenSearch)
- Fuzzy matching / typo tolerance — v2 (OpenSearch)
- Search analytics ("most searched terms") — v3+
- AI-powered search ("show me deals stalling") — v2
- Search filters within search (e.g., filter results by stage) — v2
- Saved searches (separate from saved views) — v2
- Cross-workspace search — v3+
- Search shortcuts ("d:" prefix for deals only) — v1.5
- Recent search history per user — v1.5
- Spotlight integration (Mac) / Alfred — v3+

## Notes

- **v1 DDB scans acceptable** for typical founder-led seller workspace (≤2K entities)
- **Monitor query performance:** alert if p95 >1s; sign to migrate to OpenSearch
- **Recent items cache:** updated on every entity view (write-heavy but small)
- **Saved view filters:** stored as JSON, version with schema (for migration)
- **URL params:** keep short and human-readable (e.g., `stage=discovery` not `s=d`)
- **Search index updates:** every entity write must update `_search` field (denormalization)
- **Client-side debounce:** essential for type-ahead UX (prevents API hammering)
- **Keyboard accessibility:** all interactions work via keyboard (CMD+K, arrows, Enter, ESC)
- **Mobile search:** CMD+K becomes search icon in header (no keyboard shortcut on mobile)
- **Reuse Opsler:** search bar component, filter chip patterns
