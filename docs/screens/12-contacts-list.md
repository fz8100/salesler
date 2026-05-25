# Screen 12: Contacts List

**Route:** `/contacts`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.5
**Type:** App (primary screen)

## Purpose

Browse and manage people and companies in the workspace. Quick-access contact info, deal status, last interaction. Acts as lightweight CRM database.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [Side Nav]  [People|Companies] [Search] [Filters] [+ New]    │
│             ┌────────────────────────────────────────────┐  │
│             │ Name │ Company │ Email │ Last Activity │ Deals│
│             │──────┼─────────┼───────┼───────────────┼─────│
│             │ John │ Acme    │ j@... │ 2h ago        │ 2   │
│             │ Sarah│ Anvil   │ s@... │ Yesterday     │ 1   │
│             │ Mike │ Beta    │ m@... │ 3 days ago    │ -   │
│             │ ...                                            │
│             └────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Toolbar

**Components:**
- **View toggle**: People (default) | Companies (tab switch)
- **Search bar**: searches name, email, company, tags
- **Filter dropdown**:
  - Has open deals
  - No deals
  - Last contacted (today, this week, this month, > 30 days)
  - By tag
  - By source (email, slack, x, linkedin, manual)
- **Sort dropdown**: Name (A-Z) | Last activity | Most deals | Newest added
- **"+ New Contact" button** — opens modal to manually add

**Behavior:**
- View toggle changes table columns + URL (?view=people|companies)
- Search debounced 250ms
- Filters in URL query params
- Active filters shown as chips below toolbar

### Section 2: People Table View (Default)

**Columns:**
- **Checkbox** (for bulk select)
- **Name** — avatar + name + (role if known)
- **Company** — clickable link to company view
- **Email** — primary email
- **Phone** — if available
- **Last Activity** — relative time + channel icon
- **Open Deals** — count badge (clickable → filtered pipeline)
- **Tags** — small tag chips
- **Actions** — 3-dot menu: Open, Email, Add to deal, Edit, Delete

**Behavior:**
- Click row → /contacts/[id] (Screen 13)
- Click email → opens compose with contact pre-filled
- Click company → switches to Companies view filtered to that company
- Sortable column headers
- Pagination: 50 per page or infinite scroll
- Bulk select → bulk actions toolbar appears: Add tag, Export, Delete

### Section 3: Companies Table View

**Columns:**
- **Checkbox**
- **Company** — logo + name + industry
- **Website** — clickable
- **Contacts** — count of people at this company
- **Total Deal Value** — sum of open deals
- **Status** — Active (has open deals) / Inactive (no deals)
- **Last Activity** — across all contacts
- **Tags**
- **Actions** — Open, Add contact, Edit, Delete

**Behavior:**
- Click row → company detail view (uses same /contacts/[id] but renders as company)
- Companies auto-created when emails arrive from new domains
- Click "Contacts (N)" → drills to People view filtered by company

### Section 4: Bulk Actions Toolbar

Appears when one or more rows selected:

**Components:**
- Selected count
- Actions:
  - "Add tag" — opens tag picker
  - "Add to deal" — link to existing deal or create new
  - "Export CSV"
  - "Delete" (destructive, confirm modal)
- "Clear selection" button

### Section 5: New Contact Modal

Opens when "+ New Contact" clicked:

**Components:**
- Type toggle: Person | Company
- Person fields: First name, Last name, Email, Phone, Company (autocomplete or create), Role
- Company fields: Name, Website, Industry, Description
- Tags input
- Optional: Link to deal (autocomplete)
- "Create" / "Create and add another" buttons

**Behavior:**
- Email duplicate check on blur — warn if email exists
- Company autocomplete from existing companies
- Submit → adds to list + closes modal (or stays open if "add another")

## Empty States

- No contacts: "Contacts will appear as you connect channels. Or add one manually." + "+ Add Contact" button
- No companies: "Companies will appear as contacts are added"
- No search results: "No contacts match '[query]'"
- No filtered results: "No contacts match your filters" + clear filters link

## Loading States

- Initial: skeleton rows
- Search: subtle loading indicator in search bar

## Error States

- Failed bulk action: toast with retry
- Failed delete: "Couldn't delete — some contacts have open deals"

## API Endpoints

- `GET /api/contacts?view=people|companies&search=&filters=&sort=&cursor=`
- `POST /api/contacts` — create new
- `PATCH /api/contacts/[id]`
- `DELETE /api/contacts/[id]`
- `POST /api/contacts/bulk-tag` — add tag to multiple
- `DELETE /api/contacts/bulk-delete`
- `GET /api/contacts/export?format=csv&filters=...`
- `GET /api/contacts/check-email?email=...` — duplicate check

## State Management

- View toggle in URL
- Filter/sort/search state in URL
- Selected rows in component state
- Modal state for new contact

## Mobile / PWA Adaptations

- Table → card list (each contact as a stacked card)
- Bulk select with long-press
- Filters in slide-up sheet
- Floating "+ New" button bottom-right

## Performance

- Virtualize rows when > 100 contacts
- Paginate at 50 per page or use cursor-based infinite scroll
- Search debounced server-side

## Notes

- Contacts auto-created from email sync (sender becomes contact)
- Company auto-detected from email domain
- Deduplication: same email = same contact across emails/Slack
- Custom fields (V2): allow per-workspace custom contact fields
- Import CSV (V2): bulk import from CSV with mapping
- Contact merging (V2): merge duplicate contacts
- Export gated by tier (Free can export 50/month, Pro+ unlimited)
- Activity column links should respect channel filter on click
