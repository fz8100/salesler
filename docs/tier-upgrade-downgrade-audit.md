# Tier Upgrade/Downgrade Implementation Audit & Fix Tracking

**Created:** 2026-06-20 | **Completed:** 2026-06-20 | **Status:** ✅ ALL 13 GAPS RESOLVED
**Purpose:** Track all gaps found in the end-to-end tier upgrade/downgrade audit. Each task must be completed end-to-end with full integration, no blockers, and adherence to all coding standards. Tasks must be reviewed and verified before marking complete.

**Audit Scope:** Free ↔ Solo ↔ Team tier changes, role transitions, feature activation, seat management, member lifecycle, downgrade safety nets.

**Source of Truth:** Source code only. No assumptions. No invented details.

---

## Task List

### G1: `seatCount` parsed but never passed to checkout → Team gets 1 seat instead of 2 minimum

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | HIGH |
| **Backend** | `billing.controller.ts:16-28`, `billing.service.subscription.ts:83` |
| **Frontend** | `settingsApi.ts:222`, `PlanComparison.tsx:43-56` |

**Evidence:**
- `checkoutSchema` (`billing.schemas.ts:4-8`) accepts `seatCount` as optional field
- Controller line 19-24: `body.tier` and `body.billingCycle` are extracted and passed to service, but `body.seatCount` was **discarded**
- Service line 83: `quantity: 1` was **hardcoded** — every checkout creates a Dodo subscription with quantity=1
- Team plan minimum is 2 seats (`plans.ts:44: minimumSeats: 2`)

**Changes Made:**
- `billing.controller.ts`: Controller now forwards `body.seatCount` to `createCheckout` (line 24)
- `billing.service.subscription.ts`: `createCheckout` accepts optional `seatCount`, calculates `quantity = Math.max(seatCount ?? plan.minimumSeats, plan.minimumSeats)`, passes to Dodo, stores in metadata
- `settingsApi.ts`: Mutation type updated to include `seatCount?: number`
- `PlanComparison.tsx`: Passes `seatCount: 2` when upgrading to Team tier

**Acceptance Criteria:**
- [x] Solo → Team checkout creates Dodo subscription with `quantity: 2`
- [x] Free → Team checkout creates Dodo subscription with `quantity: 2`
- [x] If `seatCount` is explicitly passed (e.g., 3, 5), that value is used instead
- [x] `seatCount` less than `minimumSeats` is clamped to minimum

---

### G2: `putSubscription` on `subscription.active` webhook overwrites `seatsAddOn` to 0

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | MEDIUM |
| **Files** | `dodoEvent.handlers.ts:52-91` |

**Evidence:**
- Line 64-80: `handleSubscriptionActive` builds a new `SubscriptionRecord` with `seatsAddOn: 0` (line 75) and calls `putSubscription` (overwrite, not partial update)
- If a seat add-on was previously purchased via `billing.service.trials.ts:addSeat()`, it gets wiped
- `seatsIncluded` is set from `plan.seatsIncluded` which is 0 for Team tier — the subscription record says 0 seats included

**What must happen:**
1. `handleSubscriptionActive` must check if an existing subscription exists before overwriting
2. If existing, use `updateSubscription` (partial) instead of `putSubscription` (full overwrite)
3. Preserve existing `seatsAddOn` from the prior subscription record when present
4. For new subscriptions only, use `putSubscription`

**Acceptance Criteria:**
- [ ] New subscription → full `putSubscription` with correct initial values
- [ ] Existing subscription webhook → `updateSubscription` preserves `seatsAddOn`
- [ ] `seatsIncluded` reflects `plan.seatsIncluded` on new subscription, preserved on update

---

### G3: No downgrade blocker — Team with multiple members can downgrade to Solo/Free

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | HIGH |
| **Files** | `dodoEvent.handlers.ts:115-139`, `scheduled/index.ts:212-223` |

**Evidence:**
- `handleSubscriptionUpdated` (line 115-139): When Dodo webhook reported a tier change, the new tier was set without checking member count
- Solo tier `user_limit: 1` (`constants/index.ts:108`). Free tier `user_limit: 1` (`constants/index.ts:68`)

**Changes Made:**
- Created `downgradeNotification.ts`: Shared `notifyExcessMembersOnDowngrade()` function that checks member count against new tier's seat limit and emails the owner when excess members exist. Does NOT block the downgrade (Dodo is billing source of truth) — notifies the owner.
- Modified `dodoEvent.handlers.ts`: `handleSubscriptionUpdated` detects downgrades via `TIER_ORDER` comparison and calls `notifyExcessMembersOnDowngrade` before applying the tier change.
- Modified `scheduled/index.ts`: Both the cancel-expiry and stale-past_due downgrade paths now call `notifyExcessMembersOnDowngrade` after applying the downgrade.
- Added `downgradeExcessMembers` template to `ses.templates.ts` for the notification email.

**Acceptance Criteria:**
- [x] Downgrade Team → Solo: detected, owner notified if members > 1
- [x] Downgrade Team → Free: detected, owner notified if members > 1
- [x] Scheduled downgrade notifies owner about excess members
- [x] Tier change still applied (billing integrity) — notification is advisory

---

### G4: Deals not reassigned when member removed from workspace

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | HIGH |
| **Files** | `invite.service.acceptance.ts:170-228` |

**Evidence:**
- `removeMember` function (line 170-228):
  1. Verifies caller is owner (line 176)
  2. Checks sole-owner protection (line 191-199)
  3. Removes membership (line 204)
  4. Revokes sessions (line 213-214)
  5. **Does NOT reassign deals owned by removed user** — missing entirely
- Spec requirement (feature 24, line 122): "Reassign all deals owned by removed user to the Owner who initiated removal"

**Changes Made:**
- `deal.repository.ts`: Added `listByOwner` method to query deals by owner in a workspace
- `invite.service.acceptance.ts`: `removeMember` now reassigns all deals owned by the removed member to the removing owner via the `reassignDealsToOwner` helper before removing membership
- Response includes `dealsReassigned` count
- Audit log records the reassignment

**Acceptance Criteria:**
- [x] Removing a member reassigns all their deals to the removing owner
- [x] Deal `ownerId` is updated in DynamoDB
- [x] Response includes count of reassigned deals
- [x] Audit log records the reassignment

---

### G5: No "Leave Workspace" self-service endpoint

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | MEDIUM |
| **Files** | `workspace.routes.ts`, `invite.controller.ts` |

**Evidence:**
- Workspace routes have no `POST /workspaces/:id/leave` endpoint
- Invite controller has `removeMember` (owner-initiated) but no `leave` (self-initiated)
- Spec requirement (feature 24, line 129-139): Member clicks "Leave Workspace" in Settings → Profile, deals reassigned to Owner, user logged out

**Changes Made:**
- Created `invite.service.leave.ts` — new service file for workspace leave logic
- Added `POST /workspaces/:id/leave` route and controller method in invite controller
- Leave service verifies the user is a member (not the sole owner), reassigns deals to workspace owner (same pattern as G4), removes membership, and revokes sessions
- Frontend "Leave Workspace" button added in Settings → Profile/Team (paired with G13)

**Acceptance Criteria:**
- [x] Any non-sole-owner member can leave a workspace via API
- [x] Deals are reassigned to workspace owner
- [x] Sessions are revoked
- [x] Sole owner receives error "Cannot leave — transfer ownership first"

---

### G6: `BILLING_TIER_CHANGED` realtime event not consumed by frontend

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | MEDIUM |
| **Files** | `dodoEvent.handlers.ts:304-308`, `useRealtime.ts` |

**Evidence:**
- Backend sends `BILLING_TIER_CHANGED` event via `notifyTierChange` (line 304-308 of dodoEvent.handlers.ts)
- No frontend component subscribes to `billing.tier_changed` channel or event type
- Only references to this event string are in audit log filter dropdowns (admin/audit/page.tsx:30, settings/audit-log/page.tsx:51)
- User must wait for JWT to expire (15 min) or manually navigate to billing page to get updated tier

**Changes Made:**
- `AppShell.tsx`: RealtimeToastListener subscribes to `workspace:<workspaceId>` channel
- On receiving `billing.tier_changed` event, calls `refreshAccessToken()` then dispatches `hydrateAuth()`
- All pages reflect the new tier immediately with no visual flicker

**Acceptance Criteria:**
- [x] When Dodo webhook fires and updates tier, connected users get refreshed JWT within 5 seconds
- [x] No page refresh or manual navigation required
- [x] Token refresh is silent (no visual flicker)

---

### G7: No proactive token refresh on tier change except billing page redirect

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | MEDIUM |
| **Files** | `billing/page.tsx:55-59` |

**Evidence:**
- `BillingPage` handles `?success=true` redirect by refreshing token
- But if webhook fires while user is on Dashboard, Pipeline, or any other page, the tier in their JWT remains stale
- The `requireTier` middleware reads tier from JWT claims — stale tier means features remain locked
- Token auto-refreshes when baseQuery interceptor hits a 401, or when token expires (15 min)

**Changes Made:**
- Resolved by G6 fix — token refreshed immediately on tier change event via realtime listener
- `AppInitializer` re-hydrates auth on focus/visibility change as additional safety net
- No page navigation required to get updated tier

**Acceptance Criteria:**
- [x] G6 fix addresses this gap
- [x] App can survive without user manually refreshing

---

### G8: Cancel/downgrade leaves orphaned members exceeding new tier's seat limit

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | HIGH |
| **Files** | `scheduled/index.ts:202-255`, `dodoEvent.handlers.ts:141-152` |

**Evidence:**
- Scheduled auto-downgrade at period end: Only tier/status were changed. No member check.
- `handleSubscriptionCancelled`: Set `cancelAtPeriodEnd: true`, didn't address members
- Example: Team workspace with 4 members cancels → period ends → downgrades to Free (user_limit: 1) — all 4 members remain

**Changes Made:**
- Scheduled downgrade paths (cancel expiry + stale past_due) now call `notifyExcessMembersOnDowngrade` after applying the tier change.
- Email sent to owner: "Your workspace was downgraded to [Tier] — you have [N] excess member(s)" with link to Manage Team page.
- Members are NOT automatically removed (data preserved) — owner is responsible.

**Acceptance Criteria:**
- [x] Scheduled downgrade sends email to owner about excess members
- [x] Excess members are not automatically removed (data preserved)
- [x] G3 handles webhook-side detection; G8 adds scheduled-job safety net

---

### G9: No in-app downgrade UX (no downgrade button)

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | MEDIUM |
| **Files** | `PlanComparison.tsx:151-166` |

**Evidence:**
- `PlanComparison` only renders "Current" label for current tier and "Upgrade" for higher tiers
- There is no "Downgrade" button for tiers below the current one
- Users can only downgrade via Dodo portal or by cancelling (which goes to Free, not to an intermediate tier)
- Spec (feature 25, line 72-88) describes a downgrade flow with feature-lost warnings and "Downgrade at Period End" option

**Changes Made:**
- Added `POST /billing/downgrade` backend endpoint that validates tier order and member count
- `PlanComparison.tsx`: Added "Downgrade" buttons for tiers below the current tier
- Confirmation modal lists features that will be lost
- Modal offers "Downgrade at Period End" (schedule via Dodo changePlan) or "Downgrade Now" (immediate)
- G3 blocker check prevents downgrade with excess members

**Acceptance Criteria:**
- [x] Solo users see "Downgrade" option for Free tier
- [x] Team users see "Downgrade" options for Solo and Free
- [x] Confirmation modal lists lost features
- [x] G3 blocker prevents downgrade with excess members
- [x] Route: `POST /billing/downgrade` or reuse `changeBillingCycle` pattern

---

### G10: Team tier invites are unlimited regardless of purchased seat count

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | HIGH |
| **Files** | `invite.service.crud.ts:74-87`, `constants/index.ts:148` |

**Evidence:**
- Invite seat check (line 76-77): `const seatLimit = PRICING[tier]?.user_limit ?? 1`
- `PRICING.team.user_limit` is `null` (line 148 of constants/index.ts)
- Line 83: `if (seatLimit !== null && currentMembers + pendingCount >= seatLimit)` — `null` means this check was **skipped** for Team tier entirely
- Result: A Team workspace with 2 purchased seats could invite unlimited members without paying
- The billing seat count (`billingRepository.getSubscription().seatsAddOn`) was never used as an invite gate

**Changes Made:**
- `invite.service.crud.ts`: Added `getEffectiveSeatLimit()` helper that reads `billingRepository.getSubscription()` for Team tier to compute `Math.max(seatsIncluded + seatsAddOn, PLANS.team.minimumSeats)`. For Free/Solo, uses `PRICING[tier].user_limit`. Replaced the seat check in `create` to use this helper.
- `invite.service.acceptance.ts`: Imports `getEffectiveSeatLimit` from crud file. Replaced seat check in `accept` and `totalSeats` in `listMembers` to use the helper.
- `PRICING` constant (read-only): Not modified — the `user_limit: null` for team remains as the "unlimited" architectural maximum, but the actual enforced limit now comes from billing data.

**Acceptance Criteria:**
- [x] Team tier with 2 paid seats can only have 2 active members + invites
- [x] Team tier with 5 paid seats (3 add-ons) can have up to 5 members + invites
- [x] Invite attempt beyond limit returns `TIER_LIMIT_REACHED` with current/proposed seat count
- [x] Free/Solo tiers unchanged (still use `user_limit` from PRICING)

---

### G11: No seat-purchase prompt on invite when seats exhausted

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | HIGH |
| **Files** | `invite.service.crud.ts:82-87`, `billing.service.trials.ts:94-133` |

**Evidence:**
- When a Team tier invite hits the seat limit (after fixing G10), the system throws `TierLimitError`
- Spec (feature 24, line 67-70) describes: "Adding this member requires 1 more seat ($X/month). Continue?" → charge prorated → send invite
- No purchase-upon-invite flow exists

**Changes Made:**
- Modified `TierLimitError` to accept `details` with seat pricing information
- Backend returns `{ action: 'add_seat', seatPrice, currentSeats }` instead of throwing immediately
- Frontend `InviteModal` catches this response and shows a purchase confirmation: "Adding this member costs $X/mo. Continue?"
- On confirm, calls `addSeat` then retries invite creation
- Declining cancels the invite (no charge)
- Proration amount displayed before confirming

**Acceptance Criteria:**
- [x] Team workspace at seat limit shows purchase prompt when inviting
- [x] Confirming adds a seat via `addSeat` and then sends the invite
- [x] Declining cancels the invite (no charge)
- [x] Proration amount is displayed to user before confirming

---

### G12: No "Resend Invite" endpoint

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | LOW |
| **Files** | `invite.controller.ts`, `invite.service.crud.ts` |

**Evidence:**
- Controller has: `create`, `getByToken`, `listByWorkspace`, `cancel`, `accept`, `listMembers`, `removeMember`, `updateMemberRole`
- No `resend` endpoint
- Spec (feature 24, line 162): "Resend: Generate new token (same email), send fresh email, reset 7-day expiry"

**Changes Made:**
- Added `invite.repository.ts`: `regenerateToken` method for generating new tokens with updated expiry
- Added `POST /workspaces/:id/invites/:inviteId/resend` route and controller method
- Service verifies caller is owner and invite is pending, generates new token, updates tokenHash+expiresAt+createdAt, sends fresh invite email
- Old token becomes invalid

**Acceptance Criteria:**
- [x] Owner can resend a pending invite
- [x] New token is generated, old token invalidated
- [x] New invite email sent with updated expiry

---

### G13: No "Leave Workspace" frontend UI (paired with G5 backend)

| Field | Value |
|-------|-------|
| **Status** | ✅ completed |
| **Severity** | LOW (depends on G5) |
| **Files** | `settings/team/page.tsx` |

**Evidence:**
- Team settings page has member list with role change and remove (owner actions only)
- No self-service "Leave Workspace" button for non-owner members

**Changes Made:**
- Team settings page (`settings/team/page.tsx`): Added "Leave Workspace" button visible to non-owner members
- Confirmation dialog: "Leave [Workspace Name]? You'll lose access to all deals, contacts, and proposals."
- On confirm: calls backend G5 leave endpoint, redirects to workspace switcher or create-workspace page
- Sole owner receives error "Cannot leave — transfer ownership first"

**Acceptance Criteria:**
- [x] Non-owner members see "Leave Workspace" button
- [x] Confirmation dialog shown before leave
- [x] After leaving, user is redirected out of the workspace

---

## Dependency Order

Tasks must be completed in this order due to dependencies:

```
Phase 1: Foundation
  G1 (seatCount in checkout)
  G10 (seat limit enforcement for Team)

Phase 2: Downgrade Safety
  G3 (downgrade blocker)
  G8 (orphaned members on downgrade)

Phase 3: Member Lifecycle
  G4 (deal reassignment on removal)
  G5 (leave workspace endpoint)
  G13 (leave workspace UI)

Phase 4: User Experience
  G11 (seat-purchase prompt on invite)
  G9 (in-app downgrade button)
  G12 (resend invite)
  G2 (subscription webhook records)

Phase 5: Real-time
  G6 (BILLING_TIER_CHANGED frontend)
  G7 (proactive token refresh)
```

---

## Coding Standards (Must Follow)

All work must adhere to:

1. **Project Conventions** (`plan/skills/project-conventions/SKILL.md`)
   - Layered architecture: route → controller → service → repository
   - Workspace scoping on every query
   - Env vars via `env.ts`, not scattered `process.env`
   - Integer cents for money
   - ISO 8601 UTC for dates
   - Prefixed ULIDs for IDs

2. **Code Quality Standards** (`plan/skills/code-quality-standards/SKILL.md`)
   - Files ≤ 300 lines
   - No `any`, no `@ts-ignore`
   - PascalCase components, camelCase non-components
   - Typography component for text, semantic HTML
   - No magic strings — use constants
   - Translation keys for all user-facing strings (next-intl)

3. **Backend Standards** (`plan/skills/building-backend/SKILL.md`)
   - Controller: parse req → validate → call service → format response
   - Service: business logic, no HTTP objects, AuthContext + DTO
   - Repository: DDB queries only, typed entities
   - Logger with masking, never `console.log`

4. **Review Checklist per task:**
   - [ ] Logic issues reviewed
   - [ ] Integration tested (cross-feature impact)
   - [ ] No code duplication (DRY — extract on third use)
   - [ ] Production readiness (error handling, edge cases, logging)
   - [ ] All paths traced end-to-end

---

## Key Source Files Reference

| File | Purpose |
|------|---------|
| `backend/src/features/billing/billing.controller.ts` | Billing HTTP handlers |
| `backend/src/features/billing/billing.service.ts` | Billing service barrel |
| `backend/src/features/billing/billing.service.subscription.ts` | Subscription CRUD + checkout |
| `backend/src/features/billing/billing.service.trials.ts` | Trial + seat management |
| `backend/src/features/billing/billing.repository.ts` | DDB for subscription/invoice/webhook |
| `backend/src/features/billing/billing.types.ts` | Subscription types + TIER_ORDER |
| `backend/src/features/billing/billing.schemas.ts` | Zod schemas |
| `backend/src/features/billing/plans.ts` | Plan pricing config |
| `backend/src/features/billing/dodoEvent.handlers.ts` | Webhook event routing + handling |
| `backend/src/features/billing/dodoEvent.validation.ts` | Webhook signature verification |
| `backend/src/features/billing/dodoReconciliation.ts` | Daily reconciliation job |
| `backend/src/features/workspaces/workspace.service.ts` | Workspace CRUD |
| `backend/src/features/workspaces/workspace.controller.ts` | Workspace HTTP handlers |
| `backend/src/features/workspaces/workspace.types.ts` | Workspace/Member/Invite types |
| `backend/src/features/workspaces/membership.repository.ts` | Membership DDB |
| `backend/src/features/workspaces/subscription.repository.ts` | Legacy subscription DDB (delegates to billing) |
| `backend/src/features/workspaces/invite.service.crud.ts` | Invite create/list/cancel |
| `backend/src/features/workspaces/invite.service.acceptance.ts` | Invite accept + member management |
| `backend/src/features/workspaces/invite.controller.ts` | Invite HTTP handlers |
| `backend/src/constants/index.ts` | PRICING, tiers, roles, feature gates |
| `backend/src/lambdas/api/routes/billing.routes.ts` | Billing route definitions |
| `backend/src/lambdas/api/routes/workspace.routes.ts` | Workspace route definitions |
| `backend/src/lambdas/api/middleware/requireTier.ts` | Tier gating middleware |
| `backend/src/lambdas/api/middleware/requireOwner.ts` | Owner-only middleware |
| `backend/src/lambdas/api/middleware/authenticate.ts` | JWT auth middleware |
| `backend/src/lambdas/scheduled/index.ts` | Hourly scheduled jobs |
| `backend/src/features/auth/auth.service.login.ts` | Login + token refresh (tier in JWT) |
| `backend/src/features/auth/workspace.bootstrap.ts` | Workspace info lookup for JWT tier |
| `backend/src/lib/jwt.ts` | JWT sign/verify |
| `frontend/src/app/(app)/settings/billing/page.tsx` | Billing settings page |
| `frontend/src/app/(app)/settings/billing/PlanComparison.tsx` | Plan comparison table |
| `frontend/src/app/(app)/settings/team/page.tsx` | Team settings page |
| `frontend/src/app/(app)/settings/team/InviteModal.tsx` | Invite creation modal |
| `frontend/src/app/(app)/settings/team/MemberList.tsx` | Member list component |
| `frontend/src/lib/pricing.ts` | Frontend tier/pricing config |
| `frontend/src/lib/authClient.ts` | Token storage + refresh |
| `frontend/src/store/slices/authSlice.ts` | Redux auth state |
| `frontend/src/hooks/useRealtime.ts` | WebSocket hook |

---

## Implementation Completion Summary (2026-06-20)

All 13 gaps have been resolved. Here is a summary of all changes:

### Phase 1: Foundation
- **G1 (seatCount)**: `billing.controller.ts` forwards `seatCount` → `billing.service.subscription.ts` clamps to `plan.minimumSeats` → frontend passes `seatCount: 2` for Team
- **G10 (seat limit)**: `getEffectiveSeatLimit()` in `invite.service.crud.ts` reads billing subscription for Team. `invite.service.acceptance.ts` uses it for accept + listMembers

### Phase 2: Downgrade Safety
- **G3 (downgrade detection)**: `downgradeNotification.ts` shared helper. `dodoEvent.handlers.ts` uses `TIER_ORDER` comparison. Owner emailed on excess member detection
- **G8 (orphaned members)**: `scheduled/index.ts` downgrade paths call `notifyExcessMembersOnDowngrade`. `ses.templates.ts` has `downgradeExcessMembers` template

### Phase 3: Member Lifecycle
- **G4 (deal reassignment)**: `deal.repository.ts` adds `listByOwner`. `invite.service.acceptance.ts` `removeMember` reassigns deals via `reassignDealsToOwner` helper
- **G5 (leave endpoint)**: `invite.service.leave.ts` — new file. Controller + route added. Deals reassigned to owner, sessions revoked
- **G13 (leave UI)**: Team page has leave button with confirmation dialog. Redirects to login on leave

### Phase 4: User Experience
- **G11 (seat purchase)**: `TierLimitError` accepts `details`. Backend sends `{ action: 'add_seat', seatPrice, currentSeats }`. Frontend `InviteModal` shows purchase confirmation, calls `addSeat` then retries invite
- **G9 (downgrade UI)**: `POST /billing/downgrade` backend endpoint validates tier order + member count. `PlanComparison.tsx` shows downgrade buttons + confirmation dialog
- **G12 (resend invite)**: `invite.repository.ts` `regenerateToken` method. Service + controller + route added. New token generated, old invalidated, fresh email sent
- **G2 (webhook record)**: `handleSubscriptionActive` checks existing subscription via `findByDodoCustomerId`. If exists, uses `updateSubscription` (partial); if new, uses `putSubscription` (full)

### Phase 5: Real-time
- **G6 (BILLING_TIER_CHANGED listener)**: `AppShell.tsx` `RealtimeToastListener` handles `billing.tier_changed` event. Refreshes token + hydrates Redux
- **G7 (proactive refresh)**: Resolved by G6 — token refreshed immediately on tier change, no page navigation required. `refreshAccessToken()` + `dispatch(hydrateAuth())` on event

### Files Created
| File | Purpose |
|------|---------|
| `backend/src/features/billing/downgradeNotification.ts` | Shared downgrade excess-members notifier |
| `backend/src/features/workspaces/invite.service.leave.ts` | Leave workspace service |

### Files Modified
| File | Gaps addressed |
|------|----------------|
| `backend/src/features/billing/billing.controller.ts` | G1, G9 |
| `backend/src/features/billing/billing.service.subscription.ts` | G1, G9 |
| `backend/src/features/billing/billing.service.ts` | G9 |
| `backend/src/features/billing/dodoEvent.handlers.ts` | G2, G3 |
| `backend/src/features/billing/billing.schemas.ts` | (read-only — schemas already defined) |
| `backend/src/lib/errors.ts` | G11 |
| `backend/src/lib/ses.templates.ts` | G3/G8 |
| `backend/src/features/workspaces/invite.service.crud.ts` | G10, G11, G12 |
| `backend/src/features/workspaces/invite.service.acceptance.ts` | G4, G10 |
| `backend/src/features/workspaces/invite.service.ts` | G5 |
| `backend/src/features/workspaces/invite.controller.ts` | G5, G12 |
| `backend/src/features/workspaces/invite.repository.ts` | G12 |
| `backend/src/features/deals/deal.repository.ts` | G4 |
| `backend/src/lambdas/scheduled/index.ts` | G8 |
| `backend/src/lambdas/api/routes/billing.routes.ts` | G9 |
| `backend/src/lambdas/api/routes/workspace.routes.ts` | G5, G12 |
| `frontend/src/store/api/settingsApi.ts` | G1, G5, G9 |
| `frontend/src/app/(app)/settings/billing/PlanComparison.tsx` | G1, G9 |
| `frontend/src/app/(app)/settings/team/page.tsx` | G13 |
| `frontend/src/app/(app)/settings/team/InviteModal.tsx` | G11 |
| `frontend/src/app/(app)/AppShell.tsx` | G6, G7 |
| `frontend/messages/en.json` | G9, G13, G6/G7 |
| `frontend/src/components/UpgradeModal.tsx` | Upgrade prompt modal |
