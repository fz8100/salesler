# Screen 19: Settings — Team

**Route:** `/settings/team`
**Auth required:** Yes (visible only on Team tier)
**Reference in app-structure.md:** Section 3.14
**Type:** App (settings)

## Purpose

Manage team members in the workspace: invites, roles, removal. Team tier feature ($199/mo).

## Layout

```
┌────────────────┬──────────────────────────────────────┐
│ Settings Nav   │ TEAM                                 │
│ ○ Profile      │ Seat usage banner                    │
│ ○ Workspace    │ "+ Invite Member"                    │
│ ● Team         │                                      │
│ ○ Integrations │ ACTIVE MEMBERS TABLE                 │
│ ○ Billing      │ Avatar │ Name │ Email │ Role │ Last │
│                │                                      │
│                │ PENDING INVITES TABLE                │
│                │ Email │ Sent │ Status │ Actions      │
└────────────────┴──────────────────────────────────────┘
```

## Sections

### Section 1: Seat Usage Banner

**Components:**
- Compact info bar at top:
  - "Using 3 of 5 seats" (with progress bar)
  - Current plan: "Team plan — 5 seats included + $29/mo per additional"
  - "Add more seats" link → /settings/billing
- If at limit: warning style + "Upgrade for more"

**Behavior:**
- Updates in real-time as members are added/removed
- Color: green (< 80%), amber (80-100%), red (over)

### Section 2: Invite Member Button

**Components:**
- Primary CTA at top-right: "+ Invite Member"
- Tier limit indicator: "(3 of 5 seats used)"
- Disabled with tooltip if at seat cap

**Invite modal:**
- Email input (required, validated)
- Role selector: Member (only — Owner role transfer is separate flow)
- Personal message (optional)
- "Send Invite" button

**Behavior:**
- Sends invite email with /accept-invite?token=[token] link (Screen 06)
- Token: 7-day expiry, single-use
- Multiple emails at once: comma-separated input (V1.5)
- After send: appears in Pending Invites table

**API:**
- `POST /api/workspace/invites` — { email, role, message }

### Section 3: Active Members Table

**Components:**
- Table columns:
  - Avatar
  - Name
  - Email
  - **Role** (Owner / Member) — editable by Owner
  - **Joined date**
  - **Last active** (relative time)
  - Actions menu (3-dot)

**Per-row actions menu:**
- View profile
- Change role (Owner only):
  - Transfer ownership (single Owner allowed, swaps roles)
  - For Members: no role changes in v1 (single Member role)
- Remove from workspace (Owner only, except self)

**Behavior:**
- Click row → preview member's recent activity (modal or side panel, V2)
- Remove member:
  - Confirmation modal: "Remove [Name] from workspace?"
  - Their deals/contacts/proposals stay (reassigned to Owner)
  - They lose access immediately
  - Email notification sent
- Transfer ownership:
  - Confirmation modal: "Transfer ownership to [Name]?"
  - Both roles swap
  - Old Owner becomes Member
  - Both receive email confirmation
- Can't remove self if Owner (must transfer first)

**API:**
- `GET /api/workspace/members`
- `PATCH /api/workspace/members/[userId]/role`
- `DELETE /api/workspace/members/[userId]`
- `POST /api/workspace/transfer-ownership` — { newOwnerId }

### Section 4: Pending Invites Table

**Components:**
- Table columns:
  - Email
  - Invited by
  - Sent date
  - Expires (relative time)
  - Status: Pending / Expired
  - Actions: Resend, Cancel

**Per-invite actions:**
- **Resend**: re-sends invite email, resets expiry
- **Cancel**: invalidates token, removes from list

**Behavior:**
- Empty section: "No pending invites"
- Auto-removes expired invites after 14 days
- Real-time updates: when invite accepted, moves from Pending → Active members

**API:**
- `GET /api/workspace/invites`
- `POST /api/workspace/invites/[id]/resend`
- `DELETE /api/workspace/invites/[id]`
- `WS /api/ws/workspace/members` — real-time member changes

### Section 5: Team Activity Summary (V2)

Future enhancement — show per-member activity:
- Deals owned
- Proposals sent
- Win rate
- Last active

For v1: skip this, point to Pipeline for filtering by owner.

## Permissions

| Action | Owner | Member |
|---|:-:|:-:|
| View team list | ✓ | ✓ |
| View pending invites | ✓ | ✓ |
| Send invites | ✓ | ✗ |
| Remove members | ✓ (not self) | ✗ |
| Transfer ownership | ✓ | ✗ |
| Cancel invites | ✓ | ✗ (only their own) |

Members see read-only view of team. Action buttons hidden/disabled.

## Empty States

- No team members beyond self: "You're the only member. Invite teammates to collaborate." + Invite button
- No pending invites: "No pending invites"

## Loading / Error States

- Initial: skeleton tables
- Invite failure: inline error (e.g., "Email already a member" / "Invalid email")
- Remove failure: toast with retry

## Tier Gating

- **Free / Solo tier**: Team page hidden from settings nav
- **Pro tier**: Team page shows 2-seat limit, can invite 1 additional member
- **Team tier**: 5 seats included, +$29/mo per additional seat (via Dodo seat-based add-on, per Opsler-proven pattern)

For non-Team tiers viewing the page:
- "Team features require the Team plan" — Upgrade CTA

## Billing Integration

- Adding a member triggers seat check:
  - If under cap: no billing change
  - If over base 5: Dodo charges additional seat ($29/mo, prorated)
- Removing a member:
  - If over base: removes one seat, prorated credit
  - If at/under base: no change
- Confirmation modal before adding paid seat:
  - "Adding [member] adds 1 seat — $29/mo additional. Continue?"

**API:**
- `POST /api/billing/check-seat-availability` — validates before invite

## Email Templates

**Invite email:**
- Subject: "[Inviter Name] invited you to [Workspace] on [Product]"
- Body: name, workspace, role, accept link, expiry
- Custom message (if provided)
- CTA: "Accept Invitation"

**Removed email:**
- Subject: "You've been removed from [Workspace]"
- Body: notification + reason (if provided) + access ended

**Role change email:**
- Subject: "Your role in [Workspace] has changed"
- Body: new role explanation

## API Endpoints Summary

- `GET /api/workspace/members`
- `PATCH /api/workspace/members/[userId]/role`
- `DELETE /api/workspace/members/[userId]`
- `POST /api/workspace/transfer-ownership`
- `GET /api/workspace/invites`
- `POST /api/workspace/invites`
- `POST /api/workspace/invites/[id]/resend`
- `DELETE /api/workspace/invites/[id]`
- `POST /api/billing/check-seat-availability`
- `WS /api/ws/workspace/members`

## State Management

- Members and invites loaded on mount
- Real-time updates via WebSocket
- Modal states for invite, remove confirmation, transfer ownership
- Bulk invite (V1.5): track multiple invite states

## Mobile / PWA Adaptations

- Tables → stacked cards (one per member/invite)
- Action menus → bottom sheets
- Invite modal full-screen

## Real-time

- Member accepts invite → moves from Pending to Active live
- Member removed → vanishes from list (for other viewers)
- Role change → reflected immediately

## Audit Logging

All actions logged:
- Member invited (by whom, email)
- Member joined (date, IP)
- Member removed (by whom, when, reason)
- Role changed (old → new)
- Ownership transferred

Audit log UI: V2 (data is logged in DynamoDB for support/debugging in v1)

## Notes

- Single Owner per workspace in v1; multiple Admins (V2)
- "Bulk invite by CSV" (V2)
- "Invite by Slack mention" (V2 integration)
- "Resend invite if not accepted in 3 days" auto-reminder (V2)
- Watch for abuse: rate-limit invite sending (10 per hour per workspace)
- SSO for enterprise (V3+)
