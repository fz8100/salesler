# Feature 24: Team Management

## Overview

Multi-user workspace functionality for Pro (2 users) and Team (5 users) tiers. Workspace owners can invite members via email, assign roles (Owner / Member), manage seat counts, and remove users. Members share pipeline, contacts, proposals, and AI features within the workspace. Designed for founder-led teams: founder + 1-2 SDRs or co-founders.

## Goals

- **Primary:** Enable founder + small team collaboration in one workspace
- **Secondary:** Smooth invite-to-active flow (<60 seconds from send to accept)
- **Tertiary:** Clear billing impact when adding/removing seats (no surprises)

## User Stories

**As a founder (Owner):**
- I want to invite my co-founder so we share the same pipeline
- I want to invite my SDR and have them work deals without seeing billing
- I want to remove a member when they leave the team
- I want to know exactly how much my bill will change when I add a seat
- I want to transfer ownership when I sell the company

**As a team member:**
- I want to receive a clear invite email and join in under a minute
- I want to know what I can/can't do (permissions)
- I want my activity (emails, calls, proposals) visible to my team
- I want to leave a workspace if I quit

## Roles & Permissions

### Owner
- Full workspace access
- Manage team (invite, remove, change roles)
- Manage billing (upgrade, downgrade, payment method)
- Manage workspace settings (name, brand voice, custom stages)
- Delete workspace (with confirmation)
- All Member permissions

### Member
- View all deals, contacts, proposals
- Create/edit/delete own deals (and shared deals per workspace setting)
- Send emails, create proposals, log voice memos
- View team activity timeline
- Cannot: manage team, billing, or workspace settings
- Cannot: delete workspace
- Cannot: see other members' email/calendar credentials

**v1: Only 2 roles (Owner, Member). v2: Admin role, granular permissions.**

## Detailed Behavior

### Invite Flow

**1. Owner clicks "Invite Member" on Settings → Team page**

Modal opens with:
- Email input (required, validated)
- Role dropdown (Owner / Member, default Member)
- Personal message (optional, 280 chars)
- "Send Invite" button

**2. System validates:**
- Email format valid
- Email not already in workspace
- Email not already pending invite (resend instead)
- Seat available (or prompt to add seat)

**3. If no seat available:**
- Show modal: "Adding this member requires 1 more seat ($X/month). Continue?"
- On confirm: charge prorated amount immediately via Dodo, increment seat count, send invite
- On cancel: close, no invite sent

**4. Backend creates invite record:**
- Generate secure token (32 bytes hex)
- Store in DynamoDB with 7-day TTL
- Send invite email via SES

**5. Invite email content:**
```
Subject: [Owner Name] invited you to [Workspace Name] on [Product]

Hey,

[Owner Name] ([owner@email.com]) invited you to join [Workspace Name] on [Product] as a [Member/Owner].

[Optional personal message]

[Accept Invite Button → app.product.com/invite/[token]]

This invite expires in 7 days.
```

**6. Invitee clicks "Accept Invite":**
- If has account: log in → auto-join workspace → redirect to dashboard
- If no account: sign up flow → on completion, auto-join workspace
- Invite token consumed (marked accepted, set joined_at)

**7. Owner sees real-time notification:**
- WebSocket message: "Sarah just joined the workspace"
- Settings → Team list updates instantly

### Seat Management

**Pro tier: 2 seats included**
- Adding 3rd seat: prompt to upgrade to Team, OR pay $49/mo per extra seat
- **v1 decision:** No extra seats on Pro; force upgrade to Team

**Team tier: 5 seats included**
- Adding 6th-10th seat: $39/mo per additional seat (prorated)
- 11+ seats: contact sales (manual, v2 self-serve)

**Seat changes affect billing immediately:**
- Add seat mid-cycle: prorated charge ($X for remaining days)
- Remove seat mid-cycle: prorated credit on next invoice (no refund)
- Dodo Payments handles proration calculation

### Remove Member

**Owner clicks "Remove" next to member name:**

1. Confirmation modal: "Remove Sarah from workspace? Her deals will be reassigned to you. This cannot be undone."
2. On confirm:
   - Reassign all deals owned by removed user to the Owner who initiated removal
   - Revoke removed user's JWT tokens (force logout across devices)
   - Email user: "You've been removed from [Workspace Name]"
   - Decrement seat count (credit billing)
   - WebSocket broadcast: "Sarah has been removed from the workspace"
3. Removed user's account still exists; they can create/join other workspaces

### Leave Workspace

**Member clicks "Leave Workspace" in their Settings → Profile:**

1. Confirmation: "Leave [Workspace Name]? You'll lose access to all deals, contacts, and proposals here."
2. On confirm:
   - Same as Remove flow but initiated by member
   - Deals reassigned to Workspace Owner (first Owner if multiple)
   - User logged out of workspace; can sign back into own account

**Owner cannot leave** unless they transfer ownership first.

### Transfer Ownership

**Owner can promote a Member to Owner, then demote self:**

1. Settings → Team → Select member → "Promote to Owner"
2. Confirmation: "Promote Sarah to Owner? She'll have full workspace access including billing."
3. On confirm: role updated, WebSocket broadcast
4. Now there are 2 Owners (multi-owner allowed in v1)
5. Original owner can demote self to Member

**Sole Owner Protection:**
- Cannot demote self if you're the only Owner
- Must promote someone first

### Pending Invites Management

**Settings → Team shows two sections:**
- **Active Members:** name, email, role, last active, [Remove] button
- **Pending Invites:** email, role, sent date, expires date, [Resend] [Cancel] buttons

**Pending invite actions:**
- **Resend:** Generate new token (same email), send fresh email, reset 7-day expiry
- **Cancel:** Delete invite record, no email to invitee

### Member Activity Visibility

**By default, all workspace activity is shared:**
- All deals visible to all members
- All emails (incoming/outgoing) visible to all members
- All proposals visible to all members
- All voice memos visible to all members
- All contacts visible to all members

**v1 limitation: No private deals.** Everything is team-visible.

**v2 plans:**
- Per-deal privacy ("Only me can see this")
- Per-contact privacy
- Sales manager view (see team's deals, members see own)

## Acceptance Criteria

### Invite Flow
- [ ] Owner can open invite modal from Settings → Team
- [ ] Email validation: rejects invalid format, duplicates, existing members
- [ ] Sending invite triggers SES email with branded template
- [ ] Token is 32 bytes hex, stored with 7-day TTL
- [ ] Personal message (optional) appears in email body
- [ ] Invite link redirects to /invite/[token] page
- [ ] Token validates: not expired, not used, exists
- [ ] Existing user: clicking link → log in → auto-join workspace
- [ ] New user: clicking link → signup → auto-join workspace
- [ ] Used token cannot be reused (idempotent)
- [ ] Owner sees real-time notification when invitee joins

### Seats & Billing
- [ ] Pro tier: max 2 active users, must upgrade to add 3rd
- [ ] Team tier: 5 seats included, 6+ at $39/mo each
- [ ] Adding seat triggers Dodo prorated charge
- [ ] Removing member generates Dodo prorated credit
- [ ] Seat count visible in Settings → Billing
- [ ] Seat changes reflect within 30 seconds

### Member Management
- [ ] Owner can change member roles (Member ↔ Owner)
- [ ] Owner can remove members (with confirmation)
- [ ] Removed member loses access immediately (JWT revoked)
- [ ] Removed member's deals reassigned to removing Owner
- [ ] Email sent to removed user explaining removal
- [ ] Member can leave workspace via own Settings
- [ ] Sole Owner cannot demote/leave without first promoting another

### Pending Invites
- [ ] Pending invites visible to Owner
- [ ] Resend regenerates token + sends fresh email
- [ ] Cancel removes invite without notifying invitee
- [ ] Expired invites (7+ days) show "Expired" badge
- [ ] Expired tokens reject acceptance attempts

### Edge Cases
- [ ] Inviting yourself: rejected
- [ ] Inviting deleted user's email: works (new account)
- [ ] Inviting user already in another workspace: works (multi-workspace OK)
- [ ] User accepting invite while logged into different account: prompts to switch
- [ ] Deleting workspace with active members: requires removing all members first

## API Contracts

### POST /api/team/invites
Send invitation
```json
Request:
{
  "email": "sarah@example.com",
  "role": "member" | "owner",
  "personalMessage": "Excited to have you!" // optional
}

Response 201:
{
  "id": "inv_abc123",
  "email": "sarah@example.com",
  "role": "member",
  "token": "[REDACTED in response after creation]",
  "expiresAt": "2026-05-31T12:00:00Z",
  "createdAt": "2026-05-24T12:00:00Z"
}

Response 402: (no seat available)
{
  "error": "SEAT_REQUIRED",
  "currentSeats": 2,
  "tier": "pro",
  "prorationAmount": 1633, // cents
  "fullPrice": 4900,
  "actionRequired": "confirm_seat_purchase"
}
```

### GET /api/team/invites
List pending invites
```json
Response 200:
{
  "invites": [
    {
      "id": "inv_abc123",
      "email": "sarah@example.com",
      "role": "member",
      "sentAt": "2026-05-24T12:00:00Z",
      "expiresAt": "2026-05-31T12:00:00Z",
      "status": "pending"
    }
  ]
}
```

### POST /api/team/invites/:id/resend
Regenerate token + resend email
```json
Response 200:
{
  "id": "inv_abc123",
  "expiresAt": "2026-06-01T12:00:00Z"
}
```

### DELETE /api/team/invites/:id
Cancel pending invite
```json
Response 204
```

### POST /api/invites/:token/accept
Accept invitation (authenticated)
```json
Response 200:
{
  "workspaceId": "ws_xyz",
  "workspaceName": "Acme Sales",
  "role": "member",
  "joinedAt": "2026-05-24T14:00:00Z"
}

Response 410: (token expired/used)
{
  "error": "INVITE_INVALID",
  "reason": "expired" | "already_used" | "cancelled"
}
```

### GET /api/team/members
List active members
```json
Response 200:
{
  "members": [
    {
      "userId": "usr_123",
      "email": "founder@acme.com",
      "name": "John Doe",
      "role": "owner",
      "joinedAt": "2026-01-01T00:00:00Z",
      "lastActiveAt": "2026-05-24T11:30:00Z",
      "avatarUrl": null
    }
  ],
  "totalSeats": 2,
  "usedSeats": 2,
  "tier": "pro"
}
```

### PATCH /api/team/members/:userId
Update member role
```json
Request:
{
  "role": "owner" | "member"
}

Response 200:
{
  "userId": "usr_456",
  "role": "owner"
}
```

### DELETE /api/team/members/:userId
Remove member from workspace
```json
Response 200:
{
  "removedUserId": "usr_456",
  "dealsReassigned": 12,
  "creditAmount": 1633 // cents prorated
}
```

### POST /api/workspace/leave
Member leaves workspace
```json
Response 200:
{
  "leftWorkspaceId": "ws_xyz"
}
```

## Data Model (DynamoDB Single-Table)

**Workspace Membership:**
- PK: `WS#<workspaceId>`
- SK: `MEMBER#<userId>`
- Attributes: `role` (owner|member), `joinedAt`, `invitedBy` (userId), `status` (active)
- GSI1: PK `USER#<userId>`, SK `WS#<workspaceId>` (for "my workspaces" query)

**Invite:**
- PK: `WS#<workspaceId>`
- SK: `INVITE#<inviteId>`
- Attributes: `email`, `role`, `token` (hashed with bcrypt), `personalMessage`, `sentAt`, `expiresAt`, `acceptedAt`, `status` (pending|accepted|cancelled|expired), `invitedBy` (userId)
- TTL: `expiresAt` (DynamoDB TTL attribute for auto-cleanup)
- GSI2: PK `INVITE_TOKEN#<tokenHash>`, SK `WS#<workspaceId>` (for accept lookup)

**Workspace:**
- PK: `WS#<workspaceId>`
- SK: `METADATA`
- Attributes: `name`, `tier`, `seatLimit`, `seatsUsed`, `ownerId` (denormalized for primary owner display), `createdAt`

## Edge Cases

**1. Multi-workspace user:** User belongs to 2+ workspaces.
- After login, show workspace switcher (workspace dropdown in header)
- Selected workspace persists in JWT claim (refresh token rotation includes workspace)
- Switching workspace: re-fetch all data (different DynamoDB partition)

**2. Race condition: 2 owners invite same person simultaneously.**
- Both invites created
- First to be accepted wins; second auto-marked expired on accept attempt
- No double-charge for seat (idempotent)

**3. Owner deletes account:**
- If sole owner: workspace deletion required first
- If multiple owners: account deleted, workspace continues with remaining owners
- User's deals reassigned to oldest remaining Owner

**4. Invite to email of existing user with verified account:**
- Send invite anyway
- On accept: prompt to log in with existing account (not signup)

**5. Workspace downgrade (Team → Pro) with 4 members:**
- Block downgrade until member count ≤ new tier limit
- Show error: "Remove 2 members before downgrading to Pro (2 seats max)"

**6. Email change after invite sent:**
- Invite tied to email at send time
- If invitee changes email before accepting: invite remains valid for original email
- User can accept while logged into account with different primary email

**7. Suspended/disabled accounts:**
- Removed members' accounts still exist (can join other workspaces)
- Workspace member with suspended account: shown as "Inactive" in member list

## Testing Steps

### Happy Path: Invite & Accept
1. Sign in as Owner (Pro tier, 1 used seat)
2. Settings → Team → "Invite Member"
3. Enter email `test+sarah@yourdomain.com`, role Member
4. Submit → see modal "Adding this member adds 1 seat ($49/mo prorated $X)"
5. Confirm → invite sent
6. Open email in another browser
7. Click "Accept Invite"
8. Sign up flow (new account)
9. After signup → redirected to workspace dashboard
10. Owner's UI updates real-time showing Sarah joined
11. Pipeline visible to Sarah (shared)
12. ✅ Both users in workspace, billing reflects 2 seats

### Edge: Expired Invite
1. Send invite
2. Manually update DDB record: `expiresAt` to past date
3. Click invite link
4. ✅ Error page: "This invite has expired. Ask [Owner] to send a new one."

### Edge: Resend Invite
1. Send invite
2. Wait, then click "Resend"
3. Old token invalidated, new token issued
4. Old link → expired error
5. New link → works

### Edge: Remove Member with Deals
1. Sarah has 5 deals owned
2. Owner removes Sarah
3. All 5 deals now owned by Owner
4. Sarah is logged out (try old JWT → 401)
5. Email arrives: "You've been removed"
6. Billing reflects 1 seat (credit issued)

### Edge: Multi-Workspace User
1. User in Workspace A and Workspace B
2. Switch via header dropdown
3. Pipeline data changes (different workspace context)
4. Refresh page → stays in selected workspace

## Performance Targets

- **Invite send:** <500ms (sync write + async SES enqueue)
- **Accept invite:** <800ms (validate token + create membership + WebSocket broadcast)
- **List members:** <200ms (single DynamoDB query)
- **Real-time member-join notification:** <2 seconds

## Out of Scope (v2+)

- Granular permissions (per-feature, per-deal access) — v2
- Admin role (between Owner and Member) — v2
- Private deals (visible to assigned member only) — v2
- Team groups / sub-teams — v3+
- SSO / SAML for enterprise — v3+
- SCIM provisioning — v3+
- Department / region segmentation — v3+
- Activity audit log (who saw which deal when) — v2 (see feature 29)
- Permission templates / role presets — v2
- Approval workflows (proposal needs Owner approval) — v3+

## Notes

- **JWT must include workspaceId** (issued on workspace selection/switch)
- **Removed users:** revoke all refresh tokens immediately (security)
- **Email invite delivery:** use SES with high-priority sending; bounces should mark invite undeliverable
- **Seat changes:** sync with Dodo webhook (subscription.updated event)
- **First member is always Owner** (created during signup)
- **Multi-owner is fine in v1:** simpler than enforcing single owner
- **Workspace switcher UX:** persistent header dropdown when user has 2+ workspaces
- **Reuse Opsler:** team invite flow patterns, Dodo seat add-on integration
