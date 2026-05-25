# Screen 10: Accept Workspace Invitation Page

**Route:** `/accept-invite?token=[token]`
**Auth required:** No (handles both new and existing users)
**Reference in app-structure.md:** Section 1 — Auth
**Type:** Auth + Workspace flow

## Purpose

Allow a user to accept a team invitation. Handles two flows: invitee has no account (signup + auto-accept) or has an account (login + accept).

## Layout

```
┌──────────────────────────────────────────────┐
│  [Logo]                                      │
├──────────────────────────────────────────────┤
│           INVITE CARD                        │
│           ┌────────────────────────────┐     │
│           │  [Inviter avatar/name]     │     │
│           │  has invited you to        │     │
│           │  [Workspace name]          │     │
│           │  as a [Role]               │     │
│           │                            │     │
│           │  [Existing user path]      │     │
│           │  OR                        │     │
│           │  [New user signup form]    │     │
│           └────────────────────────────┘     │
└──────────────────────────────────────────────┘
```

## Sections

### Section 1: Invite Context

**Components:**
- Inviter info: avatar + name + email
- Workspace name + logo (if set)
- Role being offered: "Member" or "Owner" (rare)
- Invite expiry: "Expires in [N] days"

**Behavior:**
- Loads invite details by token on mount
- If invalid/expired token: show error state

### Section 2A: For New User (No Account Exists with Invite Email)

**Components:**
- Heading: "Create your account to join"
- Pre-filled email (from invite, read-only)
- Name input
- Password input
- Primary CTA: "Create Account & Join"

**Behavior:**
1. User completes signup form
2. POST /api/auth/signup-and-accept-invite with token + name + password
3. Server creates user + accepts invite + adds to workspace as Member
4. Auto-login + redirect to /app
5. Welcome flow: brief tour of "this is [workspace] — your shared pipeline"

### Section 2B: For Existing User (Logged In)

**Components:**
- "Hi [name], join [workspace] as a [role]?"
- Primary CTA: "Accept invitation"
- Secondary: "Decline"

**Behavior:**
1. User clicks Accept
2. POST /api/workspace/accept-invite with token
3. Server adds user to workspace, redirects to /app with workspace switched to new one
4. Brief tour or notification: "Welcome to [workspace]"

### Section 2C: For Existing User (Logged Out, Account Exists with Email)

**Components:**
- Heading: "Sign in to accept"
- Login form (email pre-filled from invite, read-only)
- Password input
- Primary CTA: "Sign In & Accept"

**Behavior:**
1. User signs in
2. POST /api/auth/login-and-accept-invite with token + email + password
3. Server authenticates + accepts invite
4. Redirect to /app

### Section 3: Error / Expired States

**Components:**

*Expired token:*
- "This invitation has expired"
- "Ask [inviter] to send a new invite"

*Already accepted:*
- "You're already a member of [workspace]"
- "Go to dashboard" → /app

*Invitation revoked:*
- "This invitation has been cancelled"
- "Contact [inviter] for details"

## API Endpoints

- `GET /api/workspace/invite/[token]` — returns invite details + user existence check
  - Response: `{ workspace, inviter, role, email, expiresAt, userExists }`
- `POST /api/auth/signup-and-accept-invite` — new user path
- `POST /api/workspace/accept-invite` — existing logged-in user path
- `POST /api/auth/login-and-accept-invite` — existing logged-out user path
- `POST /api/workspace/decline-invite` — decline path

## State Management

- Loading invite details on mount
- Flow state: new user / existing logged in / existing logged out
- Form state for signup or login
- Submitting state
- Error state

## Security

- Token validated server-side every step
- Single-use token (invalidated on accept/decline)
- 7-day expiry default
- Email match enforced: invite email must match user email (for existing users)
- Rate limit accept attempts: 5 per token per hour

## Notes

- After accept, send notification to inviter: "[Name] accepted your invitation"
- Audit log: invite sent, invite accepted, invite declined, invite expired
- Multiple workspaces: user can be in multiple workspaces. After accepting new one, workspace switcher shows the new one + previous ones.
- Default role is Member. Only Owner can invite as Owner (transfer ownership flow — V2)
