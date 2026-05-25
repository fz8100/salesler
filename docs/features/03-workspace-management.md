# Feature: Workspace Management

**Category:** Foundation / Multi-tenancy
**Tier availability:** All tiers
**Status:** v1
**Build sprint:** Sprint 1
**Related screens:** Screen 18 (Workspace Settings), 06 (Accept Invite)
**Dependencies:** Authentication, Billing (for plan tier)

---

## Overview

Workspaces are the multi-tenancy unit. Every deal, contact, proposal, integration belongs to a workspace. Users can belong to multiple workspaces and switch between them. Each workspace has its own plan, settings, branding, and members.

## Goals

- **Business:** Multi-workspace support enables agencies/consultants (often have multiple clients) and tier upgrade paths (personal workspace + team workspace)
- **User:** Clean separation of concerns; switch contexts seamlessly
- **Technical:** Single-table DynamoDB design with workspace_id partition for tenant isolation

## User Stories

- As a new user, I want a workspace created automatically so I can start immediately
- As an agency owner, I want separate workspaces per client so data doesn't mix
- As a team member, I want to switch workspaces from a single dropdown
- As an Owner, I want to customize my workspace name, logo, pipeline stages
- As an Owner, I want to delete my workspace if I no longer need it

## Detailed Behavior

### Default Workspace Creation
- Created automatically on signup with name "[FirstName]'s Workspace"
- User assigned as Owner
- Default pipeline stages created: New, Qualified, Proposal, Negotiation, Closed Won, Closed Lost
- Default proposal terms populated
- Plan defaults to Free tier

### Switching Workspaces
- Dropdown in app top-bar shows all workspaces user belongs to
- Click → reloads app context, fetches new workspace data
- URL doesn't change (workspace context implicit in API calls via JWT claims)
- Workspace selection persisted in user record (`currentWorkspaceId`)

### Workspace Settings (Owner only)
- Name, logo upload, URL slug
- Default deal close date period
- Default proposal terms
- Brand voice tuning (for AI)
- Currency, date format, locale
- Custom pipeline stages

### Creating Additional Workspaces
- Limit: 1 free workspace per user (additional require paid plan)
- "+ New Workspace" button in switcher
- Each new workspace requires its own plan/billing

### Leaving / Deleting
- **Members:** can leave anytime (data stays)
- **Owners:** must transfer ownership before leaving, OR delete workspace
- Delete: soft-delete with 30-day recovery; cancels subscription; notifies members

## Acceptance Criteria

### Creation
- [ ] Default workspace created within transaction on signup (atomic with user creation)
- [ ] User assigned as Owner via `WorkspaceMember` record
- [ ] 6 default pipeline stages created in correct order
- [ ] Default proposal terms populated from template
- [ ] Plan set to Free, `subscriptionStatus=active`

### Switching
- [ ] Workspace dropdown lists only workspaces user is member of
- [ ] Current workspace marked clearly
- [ ] Click switches context within 500ms
- [ ] All subsequent API calls include new workspace_id in JWT
- [ ] WebSocket disconnects from old workspace channel, reconnects to new
- [ ] `currentWorkspaceId` updated on user record

### Settings (Owner permission)
- [ ] Non-Owners see read-only view
- [ ] All settings auto-save on blur with 500ms debounce
- [ ] Logo upload: JPG/PNG, max 5MB, square crop
- [ ] Slug update: validates uniqueness, RFC-safe characters only
- [ ] Slug used in shareable proposal URLs (`/p/[slug]/[token]` or fall back to `/p/[token]`)

### Multi-Workspace
- [ ] User can create new workspace from switcher
- [ ] Free plan: limit 1 workspace (clear messaging if at limit)
- [ ] Paid plans: unlimited workspaces (each gets own billing)
- [ ] Workspace name shown in browser tab title

### Permissions
- [ ] Only Owner can: edit name/logo/stages/terms, invite members, transfer ownership, delete workspace
- [ ] Members can: edit own profile, edit brand voice (shared), use product features
- [ ] Owner role enforced server-side (JWT claim + DB lookup)

### Deletion
- [ ] "Delete workspace" requires typing workspace name to confirm
- [ ] Requires Owner's password re-entry
- [ ] Soft-delete with `deletedAt` timestamp, 30-day recovery
- [ ] Cancels associated Dodo subscription
- [ ] Sends notification email to all members
- [ ] After 30d: hard delete triggers cascade (deals, contacts, proposals, files)

## API Contracts

```
GET /api/user/workspaces
Response: [{ id, name, slug, logo, role, plan, isCurrent }]

POST /api/workspace/switch
Request:  { workspaceId }
Response: { user, workspace, ...refreshed JWT }

POST /api/workspace/create
Request:  { name }
Response: { workspace }
Errors:   403 { code: 'plan_limit_reached' }

GET /api/workspace
Response: { id, name, slug, logo, settings, plan, memberCount }

PATCH /api/workspace
Request:  { name?, slug?, settings? }
Response: { workspace }
Errors:   400 { code: 'slug_taken' }
          403 { code: 'forbidden' }

POST /api/workspace/logo
Request:  multipart/form-data (file)
Response: { logoUrl }

DELETE /api/workspace/logo
Response: { success: true }

POST /api/workspace/leave
Response: { success: true }
Errors:   403 { code: 'owner_must_transfer_first' }

DELETE /api/workspace
Request:  { confirmName, password }
Response: { success: true, scheduledDeletionAt }
```

## Data Model

```
Workspace
PK: WORKSPACE#[id]
SK: META
Attributes:
  - id (uuid)
  - name
  - slug (lowercase, dashed)
  - logo (S3 URL)
  - ownerId (denormalized for quick lookup)
  - plan: 'free' | 'solo' | 'pro' | 'team' | 'ltd_pro'
  - subscriptionStatus: 'active' | 'past_due' | 'canceled'
  - subscriptionId (Dodo)
  - createdAt, updatedAt
  - deletedAt (null unless soft-deleted)
  - settings: {
      timezone,
      currency: 'USD',
      dateFormat: 'MM/DD/YYYY',
      defaultCloseDays: 30,
      defaultTerms: string,
      brandVoice: {
        tone: 'professional' | 'friendly' | ...,
        sampleWriting: string,
        industry: string
      }
    }

GSI1: PK=SLUG#[slug], SK=WORKSPACE#[id] — slug uniqueness lookup

WorkspaceMember
PK: WORKSPACE#[workspaceId]
SK: MEMBER#[userId]
Attributes:
  - userId
  - workspaceId
  - role: 'owner' | 'member'
  - joinedAt
  - invitedBy (userId)

GSI2: PK=USER#[userId], SK=MEMBER#[workspaceId] — user's workspaces lookup

PipelineStage (per workspace)
PK: WORKSPACE#[workspaceId]
SK: STAGE#[order]
Attributes:
  - id, name, color, order
  - isTerminal: bool (Won/Lost)
  - isDefault: bool
```

## Edge Cases

- **Owner deletes their own user account:** Auto-transfer ownership to first Member; if no Members, delete workspace
- **User belongs to deleted workspace:** Workspace switcher filters out soft-deleted unless within 30d recovery
- **Slug collision:** Auto-append number on initial creation; manual edits validate uniqueness
- **User has Free plan workspace + accepts invite to Team plan workspace:** Both work independently
- **Stage deletion when deals exist in stage:** Block deletion, prompt to move deals first
- **Brand voice changes mid-proposal generation:** New AI calls use new voice; in-flight calls use old (cache key includes voice)

## Testing Steps

### Test 1: Auto-Creation on Signup
1. Sign up new user "Jane Doe"
2. Verify: workspace "Jane's Workspace" exists
3. Verify: 6 pipeline stages created with correct order/colors
4. Verify: Jane is Owner

### Test 2: Switch Between Workspaces
1. User in 2 workspaces (A, B), current is A
2. Open workspace switcher, click B
3. Verify: API calls now include workspace B context
4. Verify: WebSocket subscribed to workspace B channel
5. Verify: `currentWorkspaceId` updated in user record
6. Refresh browser → still in workspace B

### Test 3: Members Can't Modify Owner Settings
1. User is Member of workspace
2. Open /settings/workspace
3. Verify: name, logo, stages fields are read-only
4. Try PATCH /api/workspace via direct API call
5. Verify: 403 forbidden

### Test 4: Delete Workspace Flow
1. Owner of workspace clicks "Delete workspace"
2. Type workspace name + password
3. Submit → soft-delete with 30d recovery
4. Verify: Dodo subscription canceled
5. Verify: all members receive email
6. Verify: workspace hidden from switcher
7. Wait 30d (or trigger manually in test env)
8. Verify: hard delete cascades through deals/contacts/proposals

### Test 5: Slug Uniqueness
1. Workspace A has slug "acme"
2. Create Workspace B, try to set slug "acme"
3. Verify: 400 error with clear message

## Performance Targets

- Workspace switch completes within 500ms
- Settings save within 300ms
- Workspace data load within 200ms (cached after first load)

## Out of Scope (v2+)

- Granular permission roles beyond Owner/Member (V2)
- Workspace templates (start from preset) (V2)
- Workspace transfer to different owner (V2 — currently only Member↔Owner swap)
- White-label / custom domain per workspace (V3+)
- Workspace activity log UI (V2 — data is logged in v1)
- Cross-workspace search (V2)

## Notes

- **Tenant isolation enforced at DB level:** every query includes `PK=WORKSPACE#[id]` — never trust client-supplied workspace_id, always use JWT claim
- **JWT contains current workspace_id:** simplifies API routing; rotated on workspace switch
- **Workspace switcher should be visually prominent** to encourage upgrade to additional workspaces
- **Reuse from Opsler:** multi-tenant DynamoDB patterns, JWT claim structure
- **Be careful with cascade deletes:** wrap in EventBridge job, not synchronous
