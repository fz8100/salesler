# Feature: Contacts Management (People & Companies)

**Category:** CRM Foundation
**Tier availability:** All tiers
**Status:** v1
**Build sprint:** Sprint 4
**Related screens:** Screen 12 (Contacts List), 13 (Contact Detail)
**Dependencies:** Auto-Built Pipeline, Aggregated Inbox

---

## Overview

Lightweight CRM for People and Companies. Auto-created from email sync (via email domain → company; sender → person). Manual creation and editing supported. Each contact aggregates all activity, deals, and proposals associated with them.

## Goals

- **User:** Find anyone they've ever talked to in <5 seconds with full context
- **Differentiation:** Auto-populated (no data entry) vs traditional CRMs requiring import
- **Technical:** Deduplication is hard; do it well

## User Stories

- As a user, I want a list of every prospect/customer I've talked to without manual entry
- As a user, I want to see all deals, proposals, conversations with a specific contact
- As a user, I want to manually add a contact I haven't emailed yet
- As a user, I want to merge duplicate contacts when I notice them
- As a user, I want notes about contacts to persist across deals

## Detailed Behavior

### Entity Model
Two types:
- **Person:** individual human (email, name, optional title)
- **Company:** organization (domain, name, optional website/industry)

Relationships:
- Person → Company (optional; person can be unaffiliated)
- One Person = one Company (v1; multi-company history is V1.5)

### Auto-Creation Rules

**Person (from email):**
- Email arrives → extract sender email
- If no existing Person with this email → create
- Name parsed from "From: Name <email>" header
- Email is identity key (case-insensitive normalized)

**Company (from email domain):**
- Sender domain extracted (e.g., alex@acme.com → acme.com)
- Skip personal domains: gmail.com, yahoo.com, hotmail.com, outlook.com, icloud.com, protonmail.com, etc. (curated list)
- For business domains: create if not exists
- Name auto-generated from domain (acme-corp.com → "Acme Corp")
- Person linked to Company automatically

### Manual Operations

**Add Person:**
- Form: name (req), email (req), title, company, phone, notes
- Validation: email unique within workspace
- Company can be picked (typeahead) or created new

**Add Company:**
- Form: name (req), domain, website, industry, notes
- Domain unique within workspace

**Edit:**
- Inline edit on contact detail page
- Auto-save on blur

**Merge (V1.5 — flagged for awareness):**
- Detect duplicates by email similarity (alex@acme.com vs alex.smith@acme.com)
- Suggest merge in UI
- Merge: combine activities, deals, proposals; one Person record survives

**Delete:**
- Soft delete (30d recovery)
- Cascade: deals & proposals are NOT deleted (only contact unlinked)

### Contacts List View
- Sortable table: Name | Company | Email | Last Activity | Deals (count) | Tags
- Search across name, email, company
- Filters: has open deals, has notes, tagged X, no activity 30d+
- Bulk actions: tag, delete, export

### Contact Detail Page
Tabs:
- **Overview** — vitals (name, company, email, role, tags), recent activity preview
- **Activity** — full timeline (same as deal timeline, but scoped to this person)
- **Deals** — all deals where this person is a participant
- **Proposals** — proposals sent to this person
- **Notes** — pinned, persistent (separate from activity)

### Tags
- Free-form, multi-select per contact
- Workspace-level tag pool (autocomplete from existing tags)
- Used for filtering and segmentation

## Acceptance Criteria

### Auto-Creation
- [ ] Person created from email sender within 5s of email arrival
- [ ] Email matched case-insensitively (Alex@Acme.com = alex@acme.com)
- [ ] Name extracted from email header
- [ ] Company auto-created for business domains
- [ ] Personal domains skipped (curated list)
- [ ] Company name cleaned up (`acme-corp.com` → "Acme Corp", title-case, hyphen-to-space)
- [ ] Person-Company link established

### Manual Operations
- [ ] Add Person form validates email uniqueness
- [ ] Add Company form validates domain uniqueness (if provided)
- [ ] Inline edits auto-save with 500ms debounce
- [ ] Company picker is typeahead from existing companies
- [ ] Optionally create new company inline from person form

### Listing & Search
- [ ] Contacts list paginated (50/page)
- [ ] Sort by any column
- [ ] Search debounced 250ms, full-text on name + email + company
- [ ] Filters combinable
- [ ] CSV export honors current filters

### Contact Detail
- [ ] Tabs load on demand (Activity may have many records)
- [ ] Notes auto-save (same as deal notes)
- [ ] Deals tab shows all linked deals with status + value
- [ ] Proposals tab shows all proposals sent to this contact

### Tags
- [ ] Add tag: typeahead from workspace pool OR create new
- [ ] Multiple tags per contact
- [ ] Tags filterable in list view

### Deduplication (V1)
- [ ] Email exact-match prevents duplicate Person creation
- [ ] Domain exact-match prevents duplicate Company creation
- [ ] Soft fuzzy detection (alex@acme.com vs alex.s@acme.com): flag for user review in V1.5

### Permissions
- [ ] All members can view all contacts
- [ ] All members can edit contacts (collaborative CRM)
- [ ] Soft-delete is restorable via support tool

### Performance
- [ ] List 1000 contacts <1s
- [ ] Contact detail load <500ms
- [ ] Auto-creation doesn't block email sync pipeline

## API Contracts

```
GET /api/contacts?type=person|company&search=&tag=&filter=&sort=&cursor=
Response: { contacts: [...], cursor }

GET /api/contacts/[id]
Response: {
  contact: {...},
  company: {...} | null,  # if person
  people: [{...}] | undefined,  # if company
  recentActivity: [...],
  dealsCount, proposalsCount
}

POST /api/contacts
Request:  { type, ...fields }
Response: { contact }
Errors:   400 { code: 'duplicate_email' | 'duplicate_domain' }

PATCH /api/contacts/[id]
Request:  { ...fields }
Response: { contact }

DELETE /api/contacts/[id]
Response: { scheduledDeletionAt }  # soft delete

GET /api/contacts/[id]/activity?cursor=
Response: { events: [...], cursor }

GET /api/contacts/[id]/deals
Response: { deals: [...] }

GET /api/contacts/[id]/proposals
Response: { proposals: [...] }

POST /api/contacts/[id]/notes
Request:  { notes }
Response: { success, lastEditedAt }

POST /api/contacts/[id]/tags
Request:  { add?: [string], remove?: [string] }
Response: { tags: [string] }

GET /api/contacts/tags
Response: [{ name, count }]  # workspace tag pool

POST /api/contacts/export?format=csv
Response: CSV file (background job for >1000)
```

## Data Model

```
Contact (Person)
PK: WORKSPACE#[id]
SK: CONTACT#PERSON#[id]
Attributes:
  - id (uuid)
  - type: 'person'
  - email (unique, normalized lowercase)
  - emailDomain (denormalized for company matching)
  - firstName, lastName, displayName
  - title (role)
  - phone
  - companyId (null if no company)
  - tags: [string]
  - notes (rich text)
  - source: 'auto_email' | 'manual' | 'imported'
  - createdAt, updatedAt
  - lastActivityAt
  - deletedAt
GSI1: PK=WORKSPACE#[id], SK=EMAIL#[normalized] — email uniqueness lookup
GSI2: PK=COMPANY#[companyId], SK=PERSON#[personId] — company's people
GSI3: PK=WORKSPACE#[id], SK=CONTACT_BY_ACTIVITY#[lastActivityAt]

Contact (Company)
PK: WORKSPACE#[id]
SK: CONTACT#COMPANY#[id]
Attributes:
  - id (uuid)
  - type: 'company'
  - name
  - domain (unique within workspace)
  - website
  - industry
  - logoUrl (from clearbit or similar; V1.5)
  - tags
  - notes
  - source
  - createdAt, updatedAt
  - lastActivityAt
  - peopleCount, dealsCount
GSI1: PK=WORKSPACE#[id], SK=DOMAIN#[normalized] — uniqueness lookup

# Personal domains list (constant, hardcoded; not workspace-specific)
PERSONAL_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
                    'icloud.com', 'protonmail.com', 'me.com', 'aol.com', ...]
```

## Edge Cases

- **Multiple people same email (impossible by definition):** uniqueness enforced; second creation attempts update
- **Same person, multiple emails (alex@acme.com personal, alex.smith@acme.com work):** v1 = separate contacts; user can manually merge in V1.5
- **Company changes domain (acquisition):** rare; user can rename or merge manually
- **Person changes company:** edit `companyId` to new; v1 has no employment history (V1.5)
- **Person with no name in email header:** display as email (alex@acme.com); manually editable
- **Email from team alias (sales@acme.com):** creates contact "sales" at Acme; clearly an alias; user can delete or rename
- **Long email signature with phone/title:** v1 doesn't parse; V2 could auto-extract
- **Contact with 1000s of activities:** paginate detail page activity tab; cap initial load at 50

## Testing Steps

### Test 1: Auto-Creation from Email
1. Receive email from new prospect: "John Smith <john@newcorp.com>"
2. Verify: Person record created with email=john@newcorp.com, name="John Smith"
3. Verify: Company "Newcorp" created with domain=newcorp.com
4. Verify: Person linked to Newcorp

### Test 2: Personal Domain Skip
1. Receive email from "Alex Jones <alex@gmail.com>"
2. Verify: Person created
3. Verify: NO Company auto-created (personal domain)

### Test 3: Manual Add
1. Click "+ Add Contact" in Contacts list
2. Choose Person, fill name + email + company (pick existing Acme)
3. Submit
4. Verify: contact appears in list
5. Verify: linked to Acme

### Test 4: Search & Filter
1. Have 50 contacts, 20 tagged "lead"
2. Filter by tag "lead"
3. Verify: 20 contacts shown
4. Add search "alex"
5. Verify: only matching subset

### Test 5: Contact Detail Tabs
1. Open contact with 10 activities, 2 deals, 1 proposal
2. Verify: Overview tab loads recent activity preview
3. Click Activity tab → verify all 10 events visible
4. Click Deals tab → verify both deals listed
5. Click Proposals tab → verify proposal listed

### Test 6: Tagging
1. Open contact, click "Add tag" → type "vip" → enter
2. Verify: tag added; appears in workspace tag pool
3. On another contact, add tag → autocomplete suggests "vip"

### Test 7: Soft Delete
1. Delete contact
2. Verify: removed from default list
3. Verify: deals/proposals with this contact still exist (just unlinked)
4. Filter "deleted" (admin only or via support tool)
5. Verify: contact recoverable within 30d

### Test 8: Company → People Drilldown
1. Open Acme company contact
2. Verify: list of people at Acme displayed
3. Click John Smith → goes to his contact detail

## Performance Targets

- List load (50 contacts): <500ms
- Detail load: <500ms
- Search: <300ms
- Auto-creation during email sync: <500ms per contact (parallel with email processing)

## Out of Scope (v2+)

- Multi-contact deals (one deal has 3 stakeholders) — v1.5
- Employment history (person worked at multiple companies over time) — v2
- Contact merge UI (v1: backend supports, UI v1.5)
- Auto-enrichment via Clearbit/LinkedIn (company logos, role lookup) — v1.5
- Contact import via CSV — v1.5
- AI personality summary ("This contact is detail-oriented based on email style") — v2
- Birthday/relationship-marker reminders — v2
- Contact-level email open tracking — v2
- Industry classification AI — v2
- Activity heat map (when active during week) — v2
- LinkedIn URL field with profile preview — v1.5

## Notes

- **Personal domains list** — maintain in config; update as new free email providers emerge
- **Email normalization:** lowercase, trim; for Gmail-specific: ignore dots and +aliases (`alex.smith+stuff@gmail.com` = `alexsmith@gmail.com`) - V1.5 enhancement
- **Company name cleanup:** title-case, dehyphenate, drop suffixes (Inc, LLC, Corp); imperfect but good-enough heuristic
- **Don't over-engineer dedup:** v1 = exact-match only. Fuzzy matching has too many false positives.
- **Reuse Opsler:** contact CRUD patterns if compatible
- **Contact data sensitivity:** PII; respect GDPR; export-all and delete-all account-level
