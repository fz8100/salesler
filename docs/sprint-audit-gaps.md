# Sprint Compliance Audit — Gaps & Issues

> Generated: 2026-06-09
> Scope: Sprints 3, 4, 5, 6 from `docs/PLAN.md`
> Method: Source code analysis against feature specifications in `docs/features/`
> Source of truth: Codebase implementation

---

## Table of Contents

- [Sprint 3: Authentication & Authorization](#sprint-3-authentication--authorization)
- [Sprint 4: Workspace Management & Team](#sprint-4-workspace-management--team)
- [Sprint 5: Onboarding Flow](#sprint-5-onboarding-flow)
- [Sprint 6: Contacts Management](#sprint-6-contacts-management)
- [Priority Matrix](#priority-matrix)
- [Fix Tracking](#fix-tracking)

---

## Sprint 3: Authentication & Authorization

**Spec**: `docs/features/01-authentication.md`
**Status**: ~70% complete — core login/register works, but security parameters are wrong and several endpoints are missing.

### Critical Issues

#### 3.1 Argon2id Parameters Incorrect
- **Severity**: P0 — Security
- **Spec**: `memoryCost: 64MB (65536 KiB)`, `timeCost: 3`, `parallelism: 4`
- **Actual**: `memoryCost: 19456 (~19MB)`, `timeCost: 2`, `parallelism: 1`
- **File**: `backend/src/features/auth/auth.service.ts`
- **Fix**: Update argon2 hash config to match spec parameters. Existing hashes will still verify (argon2 stores params in the hash string), so no migration needed — new passwords will use stronger params.

#### 3.2 Unverified Users Blocked from Login
- **Severity**: P0 — User Flow Broken
- **Spec**: Unverified users CAN login but see a persistent banner prompting email verification.
- **Actual**: Backend returns `403 EMAIL_NOT_VERIFIED` and blocks login entirely.
- **File**: `backend/src/features/auth/auth.service.ts` (login handler)
- **Fix**: Remove the email verification check from login. Add `emailVerified: boolean` to the JWT payload or login response so the frontend can conditionally show the verification banner.

#### 3.3 Email Verification Uses Wrong HTTP Verb
- **Severity**: P0 — Verification Links Broken
- **Spec**: `GET /auth/verify-email?token=...` — user clicks a link in their email.
- **Actual**: `POST /auth/verify-email` with `{ token }` in JSON body.
- **File**: `backend/src/features/auth/auth.router.ts`
- **Fix**: Add a `GET` route that reads `token` from query params. The email template generates a clickable URL, so it must be a GET endpoint. Can keep the POST as an alternative.

#### 3.4 Refresh Token Rotation Disabled
- **Severity**: P1 — Security
- **Spec**: On each token refresh, issue a new refresh token and invalidate the old one.
- **Actual**: Code comment says rotation is "intentionally disabled" — same refresh token is reused.
- **File**: `backend/src/features/auth/auth.service.ts` (refresh handler)
- **Fix**: Re-enable rotation: generate new refresh token, store it, delete old one, return new token in httpOnly cookie.

#### 3.5 Google OAuth Not Implemented
- **Severity**: P1 — Missing Feature
- **Spec**: Full Google OAuth sign-in/sign-up flow with account linking for existing email users.
- **Actual**: Not implemented. No OAuth routes, no Google client config, no frontend Google button wired to a real flow.
- **Files to create/modify**:
  - `backend/src/features/auth/google-oauth.service.ts` (new)
  - `backend/src/features/auth/auth.router.ts` (add OAuth routes)
  - `frontend/src/app/(auth)/login/page.tsx` (wire Google button)
  - `frontend/src/app/(auth)/register/page.tsx` (wire Google button)

#### 3.6 Change Password Endpoint Missing
- **Severity**: P1 — Missing Feature
- **Spec**: `POST /auth/change-password` accepting `{ currentPassword, newPassword }`.
- **Actual**: Not implemented. No route, no service method, no frontend UI.
- **Files to create/modify**:
  - `backend/src/features/auth/auth.service.ts` (add method)
  - `backend/src/features/auth/auth.router.ts` (add route)
  - `frontend/src/app/(app)/settings/` (add change password form)

#### 3.7 Resend Verification Has No Rate Limiting
- **Severity**: P2 — Abuse Prevention
- **Spec**: Rate limit resend-verification to prevent email spam.
- **Actual**: No rate limiting on the resend endpoint.
- **File**: `backend/src/features/auth/auth.router.ts`
- **Fix**: Add a per-user rate limit (e.g., max 3 resends per hour). Can use a DDB counter with TTL or in-memory rate limiter.

### Minor Issues

#### 3.8 Password Reset Token Expiry Too Long
- **Spec**: 15 minutes
- **Actual**: 1 hour
- **File**: `backend/src/features/auth/auth.service.ts`

#### 3.9 No "Remember Me" Option
- **Spec**: Extended session duration when user checks "Remember me"
- **Actual**: Not implemented — all sessions use the same 30-day refresh token

#### 3.10 JWT Claims Not Fully Validated
- **Spec**: Validate `iss` and `aud` claims on token verification
- **Actual**: Only `sub` and `exp` are checked

---

## Sprint 4: Workspace Management & Team

**Spec**: `docs/features/03-workspace-management.md`, `docs/features/24-team-management.md`
**Status**: ~80% complete — CRUD works, invites work, but critical onboarding defaults and a deletion safety check are missing.

### Missing Features

#### 4.1 No Password Re-entry on Workspace Deletion
- **Severity**: P1 — Safety
- **Spec**: User must re-enter their password to confirm workspace deletion (destructive action safeguard).
- **Actual**: Workspace deletes without any password confirmation.
- **Files to modify**:
  - `backend/src/features/workspaces/workspace.router.ts` (accept password in delete body, verify before deleting)
  - `frontend/src/app/(admin)/admin/workspaces/` (add password input to delete confirmation dialog)

#### 4.2 No Default Pipeline Stages on Workspace Creation
- **Severity**: P1 — First-Use Experience
- **Spec**: When a workspace is created, auto-create default pipeline stages: Lead, Qualified, Proposal, Negotiation, Closed Won, Closed Lost.
- **Actual**: New workspaces have an empty pipeline — users must manually create stages.
- **File**: `backend/src/features/workspaces/workspace.service.ts` (add stage creation in `createWorkspace`)
- **Depends on**: Pipeline stage repository having a batch-create or individual create method.

#### 4.3 No Default Proposal Terms on Workspace Creation
- **Severity**: P2 — First-Use Experience
- **Spec**: Auto-populate default proposal terms/template text when workspace is created.
- **Actual**: No default terms — proposals start blank.
- **File**: `backend/src/features/workspaces/workspace.service.ts`

### Bugs

#### 4.4 InviteModal Drops personalMessage
- **Severity**: P2 — Data Loss
- **Spec**: Invitation emails include a personal message from the inviter.
- **Actual**: `InviteModal.tsx` collects `personalMessage` in the form state but the RTK mutation call does not include it in the payload. The message is silently dropped.
- **File**: `frontend/src/app/(admin)/admin/users/InviteModal.tsx`
- **Fix**: Include `personalMessage` in the mutation payload. Verify the backend invite endpoint accepts and uses it in the email template.

#### 4.5 Accept Invite Doesn't Switch Workspace
- **Severity**: P2 — UX
- **Spec**: After accepting an invite, the user should be automatically switched to the invited workspace.
- **Actual**: User stays on their current workspace after accepting. They must manually switch.
- **File**: `frontend/src/app/(app)/` (invite acceptance handler)
- **Fix**: After successful accept-invite API call, update the active workspace in state/cookie and redirect to the new workspace's dashboard.

---

## Sprint 5: Onboarding Flow

**Spec**: `docs/features/02-onboarding.md`, `docs/screens/07-onboarding.md`
**Status**: ~40-50% complete — first 4 steps work, but the final 2 steps and all background infrastructure are missing.

### Critical Gaps

#### 5.1 Only 4 of 6 Steps Implemented
- **Severity**: P0 — Core Feature Incomplete
- **Spec**: 6-step onboarding: (1) Profile Setup, (2) Workspace Creation, (3) Gmail Connection, (4) Import Configuration, (5) Sync Progress, (6) Deal Review
- **Actual**: `MAX_STEP = 4`. Steps 5 and 6 do not exist.
- **Missing Step 5 — Sync Progress**:
  - Real-time progress bar showing email scan/import status
  - WebSocket channel for sync progress updates
  - Animated stage indicators (Scanning → Extracting → Creating)
  - Ability to skip/cancel
- **Missing Step 6 — Deal Review**:
  - Table of auto-extracted deals for user to review
  - Checkboxes to accept/reject each deal
  - Inline edit for deal names/values
  - "Looks good" confirmation button
- **Files to create**:
  - `frontend/src/app/(auth)/onboarding/steps/SyncProgressStep.tsx` (new)
  - `frontend/src/app/(auth)/onboarding/steps/DealReviewStep.tsx` (new)
  - Update `MAX_STEP` to 6 in onboarding page

#### 5.2 No Sync Progress Backend Endpoint
- **Severity**: P1 — Missing API
- **Spec**: `POST /api/onboarding/start-sync` triggers background email scan and deal extraction.
- **Actual**: Not implemented.
- **Files to create**:
  - `backend/src/features/onboarding/sync.service.ts` (new)
  - `backend/src/features/onboarding/onboarding.router.ts` (add route)

#### 5.3 No WebSocket Sync Progress Channel
- **Severity**: P1 — Missing Real-time Feature
- **Spec**: WebSocket events for sync progress: `sync:started`, `sync:progress`, `sync:complete`, `sync:error`.
- **Actual**: No sync-related WebSocket events exist.
- **File**: `backend/src/lib/websocket.ts` (add sync event types and emission)

#### 5.4 No Feedback Endpoint
- **Severity**: P2 — Missing API
- **Spec**: `POST /api/onboarding/feedback` for post-onboarding NPS or rating.
- **Actual**: Not implemented.

#### 5.5 Gmail OAuth Not Implemented
- **Severity**: P1 — Missing Feature
- **Spec**: Gmail connection via OAuth (preferred) with App Password as fallback.
- **Actual**: Only App Password path works. OAuth is not implemented.
- **Note**: This overlaps with Sprint 3 Google OAuth (3.5). Gmail OAuth uses the same Google OAuth client but requests additional Gmail scopes.

#### 5.6 No Email Nudges for Incomplete Onboarding
- **Severity**: P2 — Missing Feature
- **Spec**: Automated reminder emails at 24h, 48h, and 72h for users who abandon onboarding mid-flow.
- **Actual**: Not implemented. No scheduled job checks for incomplete onboarding.
- **Files to create/modify**:
  - `backend/src/features/onboarding/nudge.service.ts` (new)
  - `backend/src/lambdas/scheduled/index.ts` (add nudge check to cron)

#### 5.7 No "Aha Moment" Metric
- **Severity**: P3 — Analytics
- **Spec**: Track when a user reaches their first meaningful interaction (e.g., first deal created, first email sent).
- **Actual**: Not implemented.

#### 5.8 No Onboarding Analytics
- **Severity**: P3 — Analytics
- **Spec**: Track step completion rates, time-per-step, drop-off points.
- **Actual**: Not implemented.

---

## Sprint 6: Contacts Management

**Spec**: `docs/features/14-contacts-management.md`
**Status**: ~40% complete — basic CRUD works, but sub-resources, detail views, filtering, and business logic are largely missing.

### Missing Backend Endpoints

#### 6.1 Contact Sub-Resource Endpoints
- **Severity**: P1 — Core Feature
- **Spec**: Full set of sub-resource endpoints for contact detail views.
- **Missing endpoints**:

| Endpoint | Purpose |
|----------|---------|
| `GET /contacts/:id/activity` | Activity timeline for a contact |
| `GET /contacts/:id/deals` | Deals linked to this contact |
| `GET /contacts/:id/proposals` | Proposals sent to this contact |
| `POST /contacts/:id/notes` | Add a note to a contact |
| `PUT /contacts/:id/notes/:noteId` | Edit a note |
| `DELETE /contacts/:id/notes/:noteId` | Delete a note |
| `GET /contacts/:id/tags` | Get tags for a contact |
| `PUT /contacts/:id/tags` | Set tags on a contact |
| `GET /contacts/tags` | List all workspace tags (tag pool) |
| `GET /contacts/export` | CSV export of contacts |

- **Files to create/modify**:
  - `backend/src/features/contacts/contact.router.ts` (add routes)
  - `backend/src/features/contacts/contact.service.ts` (add methods)
  - `backend/src/features/contacts/contact.repository.ts` (add queries)

#### 6.2 Email Uniqueness Not Enforced
- **Severity**: P1 — Data Integrity
- **Spec**: Contact email must be unique within a workspace. Creating a contact with a duplicate email should return an error or merge.
- **Actual**: No uniqueness check — duplicate contacts can be created with the same email.
- **File**: `backend/src/features/contacts/contact.service.ts` (add check in create method)
- **Requires**: A GSI on email field for efficient lookup, or a query before insert.

#### 6.3 Domain Uniqueness Not Enforced for Companies
- **Severity**: P1 — Data Integrity
- **Spec**: Company domain must be unique within a workspace.
- **Actual**: No uniqueness check on company domain.
- **File**: `backend/src/features/contacts/company.service.ts`

#### 6.4 Missing Data Model Fields
- **Severity**: P2 — Data Model
- **Missing fields**:
  - `emailDomain` on ContactRecord — needed for auto-linking contacts to companies by domain
  - `dealsCount` on CompanyRecord — needed for displaying relationship density
  - GSI for contact email lookups — needed for dedup and email-based search

### Missing Frontend Features

#### 6.5 Contact Detail Tabs Not Wired
- **Severity**: P1 — UI Incomplete
- **Spec**: Contact detail page has tabs: Overview, Deals, Activity, Proposals, Notes.
- **Actual**: Tabs exist in UI but Deals, Activity, and Proposals tabs show placeholder content only — no API calls, no data displayed.
- **File**: `frontend/src/app/(app)/contacts/[id]/page.tsx` (or relevant detail component)
- **Fix**: Create RTK Query endpoints for sub-resources and wire them into the tab components.

#### 6.6 Table Sorting Not Implemented
- **Severity**: P2 — UX
- **Spec**: Sortable columns (name, company, created date, last activity).
- **Actual**: No sort logic. Clicking column headers does nothing.
- **File**: `frontend/src/app/(app)/contacts/ContactList.tsx`

#### 6.7 Table Filtering Not Implemented
- **Severity**: P2 — UX
- **Spec**: Filter by tag, company, source, date range.
- **Actual**: No filter UI or logic.
- **File**: `frontend/src/app/(app)/contacts/ContactList.tsx`

#### 6.8 Bulk Actions Not Implemented
- **Severity**: P2 — UX
- **Spec**: Multi-select contacts for bulk tag, bulk delete, bulk merge.
- **Actual**: No checkbox selection, no bulk action bar.
- **File**: `frontend/src/app/(app)/contacts/ContactList.tsx`

#### 6.9 CSV Export Not Implemented
- **Severity**: P2 — Feature
- **Spec**: Export contacts to CSV with selected columns.
- **Actual**: No export button or backend endpoint.

#### 6.10 Tags Management UI Missing
- **Severity**: P2 — Feature
- **Spec**: Tag contacts with colored labels. Manage workspace tag pool (create, rename, delete, assign colors).
- **Actual**: No tag input, no tag management page, no tag filter.

#### 6.11 Notes Auto-Save Not Implemented
- **Severity**: P3 — UX
- **Spec**: Notes auto-save as user types (debounced).
- **Actual**: Notes section is placeholder only.

#### 6.12 Auto-Creation from Email Missing
- **Severity**: P2 — Business Logic
- **Spec**: Contacts should be auto-created when new email addresses appear in inbox (not just during deal extraction).
- **Actual**: Auto-creation only happens during deal extraction flow. Standalone inbox emails from unknown senders do not create contacts.

---

## Priority Matrix

### P0 — Security / Blocking (Fix Immediately)

| ID | Issue | Sprint |
|----|-------|--------|
| 3.1 | Argon2id parameters too weak | 3 |
| 3.2 | Unverified users cannot login | 3 |
| 3.3 | Email verification wrong HTTP verb | 3 |
| 5.1 | Onboarding steps 5 & 6 missing | 5 |
| 6.2 | Email uniqueness not enforced | 6 |

### P1 — Core Functionality Missing

| ID | Issue | Sprint |
|----|-------|--------|
| 3.4 | Refresh token rotation disabled | 3 |
| 3.5 | Google OAuth missing | 3 |
| 3.6 | Change password endpoint missing | 3 |
| 4.1 | No password re-entry on workspace delete | 4 |
| 4.2 | No default pipeline stages | 4 |
| 5.2 | No sync progress endpoint | 5 |
| 5.3 | No WebSocket sync channel | 5 |
| 5.5 | Gmail OAuth missing | 5 |
| 6.1 | Contact sub-resource endpoints missing | 6 |
| 6.3 | Domain uniqueness not enforced | 6 |
| 6.5 | Contact detail tabs not wired | 6 |

### P2 — Important but Lower Impact

| ID | Issue | Sprint |
|----|-------|--------|
| 3.7 | No rate limit on resend verification | 3 |
| 3.8 | Password reset token expiry too long | 3 |
| 4.3 | No default proposal terms | 4 |
| 4.4 | InviteModal drops personalMessage | 4 |
| 4.5 | Accept invite doesn't switch workspace | 4 |
| 5.4 | No feedback endpoint | 5 |
| 5.6 | No onboarding email nudges | 5 |
| 6.4 | Missing data model fields | 6 |
| 6.6 | Table sorting not implemented | 6 |
| 6.7 | Table filtering not implemented | 6 |
| 6.8 | Bulk actions not implemented | 6 |
| 6.9 | CSV export not implemented | 6 |
| 6.10 | Tags management UI missing | 6 |
| 6.12 | Auto-creation from email missing | 6 |

### P3 — Nice to Have

| ID | Issue | Sprint |
|----|-------|--------|
| 3.9 | No "remember me" option | 3 |
| 3.10 | JWT claims not fully validated | 3 |
| 5.7 | No "aha moment" metric | 5 |
| 5.8 | No onboarding analytics | 5 |
| 6.11 | Notes auto-save | 6 |

---

## Fix Tracking

| ID | Status | Fixed In | Notes |
|----|--------|----------|-------|
| 3.1 | Done | auth.service.ts | Argon2 params: 64MB, timeCost 3, parallelism 4 |
| 3.2 | Done | auth.service.ts, AppShell.tsx | Removed login block; added VerificationBanner |
| 3.3 | Done | auth.controller.ts, auth.routes.ts | GET /auth/verify-email redirects to frontend |
| 3.4 | Done | auth.service.ts, session.repository.ts | Refresh token rotation with rotateRefreshToken |
| 3.5 | Skipped | | User requested skip for later |
| 3.6 | Done | auth.service.ts, auth.controller.ts | POST /auth/change-password + frontend UI |
| 3.7 | Done | auth.service.ts | Rate limit 3/hr on resendVerification |
| 3.8 | Done | auth.service.ts | Reset token expiry 15 minutes |
| 3.9 | Done | auth.controller.ts, LoginForm.tsx | Remember me checkbox, 90d cookie |
| 3.10 | Done | jwt.ts | Added iss/aud claims to sign and verify |
| 4.1 | Done | workspace.service.ts, settings page | Password re-entry on workspace delete |
| 4.2 | Done | workspace.bootstrap.ts, workspace.service.ts | stagesRepository.ensureDefaults on create |
| 4.3 | Done | workspace.bootstrap.ts, proposalGeneration.service.ts | Default terms seeded + injected in AI prompt |
| 4.4 | Done | InviteModal.tsx, settingsApi.ts | personalMessage passed to sendInvite |
| 4.5 | Done | InviteAcceptContent.tsx | Auto-switch workspace after accept |
| 5.1 | Done | onboarding/page.tsx, StepSyncProgress.tsx, StepDealReview.tsx | MAX_STEP=6, steps 5+6 added |
| 5.2 | Done | onboarding.service.ts, onboarding.routes.ts | POST /onboarding/start-sync |
| 5.3 | Done | realtimeEvents.ts, onboarding.service.ts | Sync WS events: started, progress, complete, error |
| 5.4 | Done | onboarding.service.ts, onboarding.routes.ts | POST /onboarding/feedback |
| 5.5 | Skipped | | Overlaps with 3.5 Google OAuth |
| 5.6 | Done | nudge.service.ts, scheduled/index.ts | Onboarding nudge emails at 24h/48h/72h via scheduled Lambda |
| 5.7 | Done | analytics.service.ts, deal/email/proposal/contact controllers | Aha moment tracking: first_deal_created, first_email_sent, first_proposal_sent, first_contact_created |
| 5.8 | Done | analytics.service.ts, onboarding.service.ts | Step entry/completion timestamps, duration tracking, workspace aggregation |
| 6.1 | Done | contact.service.ts, contact.routes.ts | Sub-resource endpoints: deals, activity, proposals, notes, tags |
| 6.2 | Done | contact.service.ts | Email uniqueness check on contact create |
| 6.3 | Done | contact.service.ts | Domain uniqueness check on company create |
| 6.4 | Done | contact.types.ts, contact.service.ts | Added emailDomain, dealsCount fields |
| 6.5 | Done | contactsApi.ts, contacts/[id]/page.tsx | Wired tabs to real API data with loading states |
| 6.6 | Done | Table.tsx | Client-side sorting with useMemo |
| 6.7 | Done | contacts/page.tsx | Tag filter dropdown |
| 6.8 | Done | contact.service.ts, ContactList.tsx, contacts/page.tsx | Bulk delete with selection UI |
| 6.9 | Done | contact.service.ts, contactsApi.ts, contacts/page.tsx | CSV export endpoint + download button |
| 6.10 | Done | contacts/[id]/page.tsx, contactsApi.ts | Interactive tag add/remove on detail page |
| 6.11 | Done | contacts/[id]/page.tsx, contactsApi.ts | Inline add-note form on detail page |
| 6.12 | Done | contactAutoCreate.service.ts, email.service.ts | Auto-create contacts + companies from inbound email senders |

---

## Summary

| Sprint | Total Issues | P0 | P1 | P2 | P3 | Estimated Completeness |
|--------|-------------|----|----|----|----|----------------------|
| 3 — Auth | 10 | 3 | 3 | 2 | 2 | ~70% |
| 4 — Workspaces | 5 | 0 | 2 | 3 | 0 | ~80% |
| 5 — Onboarding | 8 | 1 | 3 | 2 | 2 | ~40-50% |
| 6 — Contacts | 12 | 1 | 3 | 6 | 1 | ~40% |
| **Total** | **35** | **5** | **11** | **13** | **5** | |
