# Feature: Team Roles & Seat-Based Billing

**Category:** Team / Billing  
**Tier availability:** Team tier only (base 5 seats included; extra seats $29/seat/mo)  
**Status:** v1  
**Build sprint:** Sprint 4 extension (or Sprint 24)  
**Related screens:** Settings → Team (Screen 19), Settings → Billing (Screen 21)  
**Dependencies:** Workspace Management (Feature 03), Team Management (Feature 24), Billing (Feature 25), Authentication (Feature 01)

---

## Overview

Extend team management to support multi‑role permissions (Admin, Member, Viewer) and seat‑based billing for teams larger than 5 users. Admins can invite members, assign roles, and manage seats. The system enforces role‑based access control (RBAC) and automatically bills for extra seats via Dodo.

## Goals

- **Primary:** Allow small sales teams (up to 15–20 users) to collaborate within a single workspace with clear permission levels.
- **Secondary:** Provide a simple, self‑service way for owners to add/remove seats with automatic prorated billing.
- **Tertiary:** Keep the system simple – no complex workflows, territory routing, or custom fields. Just roles and seat counting.

## User Stories

**As a workspace Owner/Admin:**

- I want to assign different roles to team members (Admin, Member, Viewer) so they have appropriate access.
- I want to invite new members and know exactly how many seats are used and how much it costs.
- I want to remove a member and have the seat count adjust and billing prorate immediately.
- I want to see a clear dashboard of who is on my team and their roles.

**As a team Member:**

- I want to create deals, send proposals, and view all workspace data (except billing/settings).
- I want to know that I cannot manage billing or invite other people.

**As a team Viewer (future):**

- I want to view all deals and contacts but cannot create or edit anything.

**As the system:**

- I want to enforce permissions consistently at the API and UI level.
- I want to track seat usage and trigger billing add‑ons automatically.

## Detailed Behavior

### Roles & Permissions

Three roles are defined:

| Role              | Permissions                                                                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Admin**         | Full access: manage workspace settings, billing, team (invite/remove/change roles), see all data, create/edit/delete deals, contacts, proposals. |
| **Member**        | Create/edit/delete their own deals and proposals; view all data in the workspace; cannot manage team/billing/settings.                           |
| **Viewer** (v1.5) | Read‑only access to all data; cannot create or edit anything. (Defer to v1.5; in v1 only Admin and Member exist.)                                |

**Role hierarchy:** Admin > Member > Viewer. All permissions are checked server‑side.

**Default role on invite:** Member (unless the inviter explicitly chooses Admin).

### Invite Flow Enhancements

The existing invite modal (Screen 19) gains a **Role selector**:

- Dropdown with options: `Member` (default), `Admin` (only available to existing Admins).
- If the inviter is not an Admin, the role selector is disabled and defaults to `Member`.

**Seat availability check** before sending the invite:

- `seatsUsed` (active members) + `pendingInvites` (invites not yet accepted) must be ≤ `seatLimit`.
- If not, the system shows a modal: _“This workspace has 5 seats. Adding a new member requires an extra seat for $29/mo (prorated).”_
  - **Buttons:** `Add seat & invite` / `Cancel`.
  - On confirm: the seat is added via Dodo (prorated charge), `seatLimit` increments by 1, and the invite is sent.
- If the workspace is already over‑limit (e.g., seats added previously), the check still works.

**Seat count tracking:**

- `seatsUsed` = count of active members (status=active) in the workspace.
- `pendingInvites` = count of invites with status=pending.
- When an invite is accepted, `pendingInvites` decrements, `seatsUsed` increments (but no billing change because the seat was already paid for when the invite was sent).
- When a member is removed, `seatsUsed` decrements and a prorated credit is issued via Dodo.

### Role Changes

- **Admins** can change the role of any other member (including other Admins) via the Team page.
- **Admins cannot demote themselves** if they are the only Admin (to avoid losing workspace control).
- When a role changes, the user’s JWT is invalidated (refresh token rotation) so they must re‑authenticate with the new role.

### Seat & Billing Integration

**Data model on Workspace Subscription:**

```typescript
{
  tier: 'team',                       // base tier
  seatLimit: 5,                       // number of seats included
  seatsUsed: number,                  // active members
  pendingInvites: number,             // pending invites counting toward limit
  extraSeatAddOnId: string | null,    // Dodo add‑on product ID for extra seats
  // ... other subscription fields (from Feature 25)
}
```

**Pricing:**

- Base Team tier: **$49/seat** for the first 5 seats – billed as a fixed amount (e.g., $245/mo) using Dodo’s subscription product.
- Extra seats: **$29/seat/mo** – each extra seat is a separate Dodo **add‑on** (or a separate subscription item) that is prorated when added/removed.

**Billing workflow:**

1. **Adding a seat** (via invite or manual adjustment):
   - Call Dodo API to add an add‑on (or update subscription quantity).
   - Dodo prorates the charge for the remainder of the billing cycle.
   - On success, increment `seatLimit` in our DB.
2. **Removing a seat** (when a member is removed or leaves):
   - Call Dodo API to remove the add‑on.
   - Dodo issues a prorated credit on the next invoice.
   - On success, decrement `seatLimit`.

**Webhook handling (Feature 25):**

- Already existing Dodo webhooks (`invoice.paid`, `subscription.updated`) will reflect the new seat count. Our system must reconcile the `seatLimit` with Dodo’s subscription quantity to ensure consistency.

**Edge cases:**

- If Dodo API fails, the seat addition/removal is rolled back (or queued for retry).
- Removing a member should not immediately delete their data; deals/contacts are reassigned to the Admin who initiated removal.

### API Contracts

All endpoints below require authentication and workspace context.

#### Role Management

```json
PATCH /api/team/members/:userId
Request:  { role: "admin" | "member" }
Response: 200 { userId, role, updatedAt }
Errors: 403 if not Admin; 400 if trying to demote sole Admin.
```

#### Seat & Invite

```json
POST /api/team/invites
Request:  { email, role: "member" | "admin" (optional), personalMessage? }
Response: 201 { invite }
Errors: 403 if not Admin; 402 if seat limit reached (with proration details).
        402 response body: { error: "SEAT_LIMIT_REACHED", proratedCost: 1234, currentSeatLimit: 5 }

POST /api/team/invites/:id/resend
DELETE /api/team/invites/:id

POST /api/team/seats/add
Request:  { count: 1 }  // only used for manual adjustments if needed; usually triggered by invite
Response: 200 { newSeatLimit, proratedCost }

POST /api/team/seats/remove
Request:  { count: 1 }  // automatically called when member removed
Response: 200 { newSeatLimit, creditAmount }
```

#### Role Enforcement Middleware

We create a reusable middleware:

```typescript
requireRole(role: 'admin' | 'member' | 'viewer')
```

This is applied to all endpoints in the routes.

#### Frontend: Team Page updates

- Member list now shows a **Role badge** (Admin/Member).
- Each member row has a **Role dropdown** (for Admins only) to change roles.
- The **Invite Member** button opens the modal with the role selector.
- **Seat usage** indicator: “X of Y seats used” with a progress bar.
- When seat limit is reached, the invite button is disabled and a tooltip “Add a seat to invite more members” appears, with a link to the billing page.

#### Frontend: Billing page

- Show current plan: “Team – 5 seats included”.
- Show extra seats count and cost: “+4 seats @ $29/mo = $116/mo”.
- Button: “Add seats” → modal to increase seat count (with prorated cost preview).
- Button: “Remove seats” → decreases seat count (with credit preview).
- **Note:** The billing page must be accessible only to Admins.

### Acceptance Criteria

- [ ] Admins can invite members and assign roles (Admin/Member).
- [ ] Non‑Admins cannot invite, change roles, or manage billing.
- [ ] Seat limit enforced: invites blocked if seats used + pending ≥ seat limit.
- [ ] Adding a seat via invite triggers Dodo add‑on and prorated charge; `seatLimit` increments.
- [ ] Removing a member decrements `seatLimit` and issues Dodo credit.
- [ ] Role changes are reflected immediately and user must re‑authenticate.
- [ ] The Team page shows role badges, seat usage, and role change dropdown for Admins.
- [ ] The Billing page shows seat count and allows adding/removing seats.
- [ ] Webhooks for subscription updates reconcile seat counts.
- [ ] All API endpoints enforce role permissions correctly.

### Data Model (Additions / Changes)

#### Workspace Subscription (already exists, extend)

```typescript
PK: WS#<workspaceId>
SK: SUBSCRIPTION
Attributes:
  - tier: 'team'
  - seatLimit: number (default 5)
  - seatsUsed: number
  - pendingInvites: number
  - extraSeatAddOnId: string (Dodo add‑on product ID)
  // ... other subscription fields
```

#### Workspace Member (already exists, extend)

```typescript
PK: WS#<workspaceId>
SK: MEMBER#<userId>
Attributes:
  - userId
  - role: 'admin' | 'member'
  - joinedAt
  - invitedBy
  - status: 'active' (or 'pending' if we store pending invites here – but we'll keep separate invite table)
```

#### Invite (already exists, extend)

```typescript
PK: WS#<workspaceId>
SK: INVITE#<inviteId>
Attributes:
  - email
  - role: 'admin' | 'member' (default member)
  // ... existing fields
```

### Acceptance Criteria (Detailed)

See above.

### Testing Steps

1. **Invite with role**: Admin invites a new user as Admin. Verify they become Admin after accepting.
2. **Seat limit block**: Workspace with 5 seats used and 0 pending. Attempt to invite a 6th member. Verify modal appears with prorated cost. On confirm, seatLimit becomes 6, Dodo add‑on is charged, invite sent.
3. **Remove member**: Admin removes a member. Verify seatLimit decrements, Dodo credit issued, member's access revoked.
4. **Role change**: Admin changes a Member to Admin. Verify the user’s JWT is invalidated; after re‑login, they have Admin permissions.
5. **Non‑Admin permissions**: Member tries to access `/api/team/invites` → 403.
6. **Webhook reconciliation**: Simulate Dodo subscription update; verify `seatLimit` matches.
7. **Pending invite counting**: Send invite, check `pendingInvites` increments. Accept it, verify `pendingInvites` decrements and `seatsUsed` increments (no additional billing).

### Performance Targets

- Invite creation: <500ms.
- Seat add/remove via Dodo: <2s (including API call).
- Role change: <500ms, JWT invalidation immediately.

### Out of Scope (v2+)

- Granular per‑deal permissions (e.g., private deals).
- Multi‑workspace seat sharing.
- Viewer role (v1.5).
- Manager dashboard with detailed activity reports.
- SSO / SAML.
- Export of team data.

### Notes

- **JWT role claim**: The role should be included in the JWT (e.g., `role: 'admin'`). It should be refreshed on role change.
- **Workspace switcher**: Ensure that switching workspaces loads the correct role for that workspace.
- **Dodo add‑on**: In Dodo, we create a separate product for extra seats (e.g., “Team Extra Seat”) with $29/mo recurring price. We use the subscription item API to add/remove it.
- **Idempotency**: The seat add/remove actions should be idempotent – use a lock or idempotency key to avoid double‑billing.
- **Fallback**: If Dodo API is unreachable, queue the action and retry; the user should see a pending state.
- **Reuse from Opsler**: The team invite flow (email sending, token acceptance) is already implemented; we extend the role field.
