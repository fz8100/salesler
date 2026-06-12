# Pricing Implementation Audit: Guide vs Codebase

**Audit date:** 2026-06-10
**Guide document:** `docs/pricing-implementation-guide.md` (v2.0)
**Methodology:** Full source code review across backend, frontend, and chrome-extension directories.
**Source of truth:** Codebase only. No assumptions or invented details.

---

## Executive Summary

The codebase implements the **old 4-tier pricing model** (Free/Solo/Pro/Team at $0/$49/$99/$199). The pricing guide requires a **new 3-tier model** (Free/Solo/Team at $0/$49/$49-per-seat). The "Pro" tier must be eliminated entirely. Across backend, frontend, and billing integration, **78 gaps** were identified spanning tier definitions, feature gates, entity limits, trial logic, billing configuration, and frontend UI.

---

## Gap Categories

| Category | Gaps Found | Severity |
|----------|-----------|----------|
| Tier System (Pro tier removal) | 12 | Critical |
| PRICING Config & Feature Gates | 8 | Critical |
| Entity Limits Not Enforced | 9 | High |
| Feature Gate Misalignments | 14 | High |
| Trial Logic | 6 | High |
| Billing/Plans Configuration | 7 | High |
| Frontend UI Misalignments | 10 | Medium |
| Workspace Model | 4 | Medium |
| Usage Tracking Gaps | 4 | Medium |
| Upgrade Trigger UX | 4 | Medium |

---

## 1. Tier System — Pro Tier Must Be Removed

### GAP-1: Tier enum still includes 'pro'
- **File:** `backend/src/constants/index.ts:4`
- **Current:** `export const TIERS = ['free', 'solo', 'pro', 'team'] as const;`
- **Required:** `export const TIERS = ['free', 'solo', 'team'] as const;`
- **Impact:** All tier type definitions, comparisons, and switch statements reference 4 tiers.

### GAP-2: TIER_LIMITS includes 'pro' row
- **File:** `backend/src/constants/index.ts:16`
- **Current:** `pro: { users: 2, proposals: 100, followups: 200, voice: true, voiceMinutes: 60, brief: true, reminders: true, aiReasons: true }`
- **Required:** Remove entirely. Redistribute features to Solo and Team per guide.

### GAP-3: TIER_ORDER includes 'pro'
- **File:** `backend/src/features/billing/billing.types.ts:62-67`
- **Current:** `{ free: 0, solo: 1, pro: 2, team: 3 }`
- **Required:** `{ free: 0, solo: 1, team: 2 }`

### GAP-4: PLANS config includes 'pro'
- **File:** `backend/src/features/billing/plans.ts:35-46`
- **Current:** Pro plan defined: `{ tier: 'pro', monthly: 9900, annual: 95000, seatsIncluded: 2 }`
- **Required:** Remove pro plan entirely.

### GAP-5: Checkout schema accepts 'pro'
- **File:** `backend/src/features/billing/billing.schemas.ts:5`
- **Current:** `z.enum(['solo', 'pro', 'team'])`
- **Required:** `z.enum(['solo', 'team'])`

### GAP-6: Admin service references 'pro'
- **File:** `backend/src/features/admin/admin.schemas.ts` and `admin.service.ts:34`
- **Current:** Admin tier enum and overview both include 'pro'.
- **Required:** Remove 'pro' from admin tier handling.

### GAP-7: JWT/auth types reference 'pro'
- **File:** `backend/src/features/auth/auth.service.ts:153` and `backend/src/lib/jwt.ts`
- **Current:** JWT payload tier type includes 'pro'.
- **Required:** Remove 'pro' from JWT tier type.

### GAP-8: Frontend User type includes 'pro'
- **File:** `frontend/src/lib/authClient.ts:8`
- **Current:** `tier: 'free' | 'solo' | 'pro' | 'team'`
- **Required:** `tier: 'free' | 'solo' | 'team'`

### GAP-9: Frontend PlanComparison has 4 tiers
- **File:** `frontend/src/app/(app)/settings/billing/PlanComparison.tsx:17`
- **Current:** `const TIERS = ['free', 'solo', 'pro', 'team'] as const;`
- **Required:** `const TIERS = ['free', 'solo', 'team'] as const;`

### GAP-10: Frontend PlanComparison FEATURES array has 'pro' column
- **File:** `frontend/src/app/(app)/settings/billing/PlanComparison.tsx:19-29`
- **Current:** Each feature row has a `pro` value.
- **Required:** Remove all `pro` values. Update remaining values per guide.

### GAP-11: Frontend tierOrder map includes 'pro'
- **File:** `frontend/src/app/(app)/settings/billing/PlanComparison.tsx:72`
- **Current:** `{ free: 0, solo: 1, pro: 2, team: 3 }`
- **Required:** `{ free: 0, solo: 1, team: 2 }`

### GAP-12: Dashboard tier checks reference 'pro'
- **File:** `frontend/src/app/(app)/dashboard/DashboardClient.tsx:53-64`
- **Current:** `hasVoice = tier === 'pro' || tier === 'team'` and `skip: tier !== 'pro' && tier !== 'team'`
- **Required:** `hasVoice = tier === 'solo' || tier === 'team'` and `skip: tier === 'free'`

---

## 2. PRICING Config & Feature Gate Functions

### GAP-13: No centralized PRICING constant as specified in guide
- **File:** Guide section 3.2 specifies a comprehensive `PRICING` constant with nested `limits` and `features` objects per tier.
- **Current:** Only `TIER_LIMITS` exists in `constants/index.ts` with 8 fields. `PLANS` in `plans.ts` covers billing prices only.
- **Required:** A single `PRICING` object with:
  - `limits`: active_deals, total_contacts, companies, gmail_accounts, calendar_accounts, pipelines, workspaces, storage_gb, email_history_days, slack_channels, ai_proposals_per_month, voice_memos_per_month, ai_followup_drafts
  - `features`: 16 boolean feature flags (ai_email_classification, auto_built_pipeline, ai_follow_up_drafts, ai_proposal_generation, ai_daily_brief, smart_reminders, voice_memos, brand_voice_tuning, multi_pipeline, multi_workspace, audit_log, api_access, custom_proposal_branding, lead_routing, shared_pipeline, team_features)

### GAP-14: No `canUseFeature()` function
- **File:** Guide section 3.3
- **Current:** Feature gates are scattered across individual services with inline checks (`ctx.tier === 'free'`, `TIER_LIMITS[tier].voice`, etc.)
- **Required:** Central `canUseFeature(workspace, feature)` function checking `PRICING[tier].features[feature]`.

### GAP-15: No `isWithinLimit()` function
- **File:** Guide section 3.3
- **Current:** Only proposal quota has atomic limit checking in `quota.service.ts`. Other limits (deals, contacts, companies, pipelines, etc.) are not checked at all.
- **Required:** Central `isWithinLimit(workspace, limit, currentUsage)` function.

### GAP-16: No `getRemainingQuota()` function
- **File:** Guide section 3.3
- **Current:** Follow-up endpoint returns `{ used, limit, remaining }` inline. Proposal quota service has no remaining endpoint.
- **Required:** Central `getRemainingQuota(workspace, limit, currentUsage)` function.

### GAP-17: No frontend `useFeatureAccess` hook
- **File:** Guide section 3.5
- **Current:** Frontend does inline tier checks like `user?.tier !== 'free'` or `tier === 'pro' || tier === 'team'` scattered across components.
- **Required:** Central hook: `const { canUse, remaining } = useFeatureAccess()`.

### GAP-18: No UpgradeModal component as specified
- **File:** Guide section 3.6
- **Current:** Individual components show upgrade prompts inline with links to `/settings/billing`. No standardized `UpgradeModal` with feature preview, pricing CTA, and trial button.
- **Required:** Reusable `UpgradeModal` component with `FEATURE_INFO` constants per guide section 3.6.

### GAP-19: No FEATURE_INFO constants
- **File:** Guide section 3.6
- **Current:** No centralized mapping of feature → title, description, icon, tier, price, preview component.
- **Required:** `FEATURE_INFO` object for each gated feature to power upgrade modals.

### GAP-20: No standard FEATURE_NOT_AVAILABLE / USAGE_LIMIT_EXCEEDED response format
- **File:** Guide section 3.4
- **Current:** Error responses vary: some use `TierLimitError`, some use `AuthorizationError`, some return 402, 403.
- **Required:** Standardized JSON response: `{ error: 'FEATURE_NOT_AVAILABLE', message, upgrade_url }` or `{ error: 'USAGE_LIMIT_EXCEEDED', message, resets_at, upgrade_url }`.

---

## 3. Entity Limits Not Enforced

### GAP-21: Active deals limit not enforced
- **File:** `backend/src/features/deals/deal.service.ts`
- **Current:** No limit on deal creation for any tier.
- **Required per guide:** Free: 100 active deals (Won/Lost don't count), Solo/Team: unlimited.
- **Missing:** Count check before deal creation, exclusion of Won/Lost from count.

### GAP-22: Total contacts limit not enforced
- **File:** `backend/src/features/contacts/contact.service.ts`
- **Current:** No limit on contact creation for any tier.
- **Required per guide:** Free: 1,000 contacts, Solo/Team: unlimited.

### GAP-23: Companies limit not enforced
- **File:** `backend/src/features/contacts/company.repository.ts`
- **Current:** No limit on company creation for any tier.
- **Required per guide:** Free: 500 companies, Solo/Team: unlimited.

### GAP-24: Pipeline count limit not enforced per tier
- **File:** `backend/src/features/deals/deal.service.ts:452`
- **Current:** Hard limit of 10 stages per pipeline (all tiers). No multi-pipeline support at all — only stages are managed, not separate pipelines.
- **Required per guide:** Free: 1 pipeline, Solo: 3 pipelines, Team: unlimited pipelines.
- **Missing:** Pipeline entity/model, pipeline count check per tier.

### GAP-25: Workspace count limit not enforced
- **File:** `backend/src/features/workspaces/workspace.service.ts`
- **Current:** No limit on workspace creation for any tier.
- **Required per guide:** Free: 1 workspace, Solo: 1 workspace, Team: 3 workspaces.

### GAP-26: Calendar account limit not enforced
- **File:** `backend/src/features/calendar/calendar.service.ts`
- **Current:** No account count limit. Route-level `requireTier('solo')` blocks Free entirely.
- **Required per guide:** Free: 1 calendar, Solo: 2 calendars, Team: 3 per seat.
- **Note:** Guide says Free tier includes Google Calendar, but current code blocks Free entirely.

### GAP-27: Slack channel connection limit not enforced
- **File:** `backend/src/features/slack/slack.service.ts`
- **Current:** Free tier blocked entirely. Solo+ can connect unlimited channels.
- **Required per guide:** Free: 1 channel, Solo: 5 channels, Team: unlimited.
- **Note:** Guide says Free tier includes Slack integration with 1 channel limit, but current code blocks Free entirely.

### GAP-28: Storage limit not tracked or enforced
- **Current:** No storage tracking exists anywhere in the codebase.
- **Required per guide:** Free: 1 GB, Solo: 10 GB, Team: 50 GB per seat.

### GAP-29: Email history retention not tier-specific
- **File:** `backend/src/features/ai/emailClassification.service.ts:84-85`
- **Current:** All tiers get 90-day TTL on email classification records.
- **Required per guide:** Free: 90 days, Solo/Team: unlimited retention.

---

## 4. Feature Gate Misalignments

### GAP-30: Free tier gets 3 AI proposals/month (guide says 0)
- **File:** `backend/src/constants/index.ts:14`
- **Current:** `free: { proposals: 3 }`
- **Required per guide:** Free: 0 AI proposals. AI proposal generation is fully locked for Free.

### GAP-31: Voice memos gated to Pro+ (guide says Solo+)
- **File:** `backend/src/lambdas/api/routes/voice.routes.ts:10-11`
- **Current:** `requireTier('pro')` — blocks Free and Solo.
- **Required per guide:** Solo: 50 voice memos/month, Team: 200/seat/month.
- **Also:** `backend/src/constants/index.ts:15` has `solo: { voice: false, voiceMinutes: 0 }`.

### GAP-32: Daily brief gated to Pro+ (guide says Solo+)
- **File:** `backend/src/lambdas/api/routes/dashboard.routes.ts:10-11`
- **Current:** `requireTier('pro')` — blocks Free and Solo.
- **Required per guide:** Solo and Team get daily brief.
- **Also:** `backend/src/constants/index.ts:15` has `solo: { brief: false }`.

### GAP-33: AI email classification not gated for Free tier
- **File:** `backend/src/features/ai/emailClassification.service.ts`
- **Current:** Available to all tiers including Free. No tier check.
- **Required per guide:** Free: no AI email classification. Manual deal linking only.

### GAP-34: Auto-built pipeline from email not gated for Free tier
- **File:** `backend/src/features/ai/dealExtraction.service.ts`
- **Current:** Available to all tiers. No tier check.
- **Required per guide:** Free: no auto-built pipeline. Solo/Team: enabled.

### GAP-35: AI follow-up drafts limit wrong for Solo
- **File:** `backend/src/constants/index.ts:15`
- **Current:** `solo: { followups: 50 }`
- **Required per guide:** Solo: unlimited AI follow-up drafts. 50/month is not correct per the guide.

### GAP-36: Smart reminders gating incorrect
- **File:** `backend/src/constants/index.ts:14`
- **Current:** `free: { reminders: false }`, Solo gets reminders.
- **Required per guide:** Free: no smart reminders/urgency ranking. Solo/Team: enabled.
- **Status:** This is actually correct for Free. But AI reasoning (`aiReasons`) is gated to Pro+ when guide says Solo should have it.

### GAP-37: AI attention reasons gated to Pro+ (guide says Solo+)
- **File:** `backend/src/constants/index.ts:15`
- **Current:** `solo: { aiReasons: false }` — Pro+ only.
- **Required per guide:** Smart reminders/urgency ranking available for Solo and Team.

### GAP-38: Calendar integration blocks Free tier entirely (guide says Free gets 1)
- **File:** `backend/src/lambdas/api/routes/calendar.routes.ts:13`
- **Current:** `requireTier('solo')` — Free cannot use calendar at all.
- **Required per guide:** Free: 1 Google Calendar account.

### GAP-39: Slack integration blocks Free tier entirely (guide says Free gets 1 channel)
- **File:** `backend/src/features/slack/slack.service.ts:44-48`
- **Current:** Free tier throws `TierLimitError`.
- **Required per guide:** Free: 1 Slack channel connected.

### GAP-40: Chrome extension blocks Free tier (guide says Free gets it)
- **File:** `backend/src/lambdas/api/routes/extension.routes.ts:9`
- **Current:** `requireTier('solo')` — Free cannot use extension.
- **Required per guide:** Chrome extension, X DM capture, LinkedIn DM capture all available in Free.

### GAP-41: API access not gated to Team tier
- **File:** `backend/src/lambdas/api/routes/apiKey.routes.ts`
- **Current:** API keys require owner role only. No tier check.
- **Required per guide:** API access is Team-only feature.

### GAP-42: E-signature gated to Solo+ (guide says Free gets it)
- **File:** `backend/src/features/ai/quota.service.ts:119-124`
- **Current:** `if (tier === 'free') throw TierLimitError`
- **Required per guide:** E-signature (HTML5 canvas) is available in Free tier.

### GAP-43: Custom branding on proposals not gated
- **Current:** No `custom_proposal_branding` feature gate found in proposal service.
- **Required per guide:** Free: no custom branding. Solo/Team: enabled.

---

## 5. Trial Logic

### GAP-44: No trial logic implemented
- **Current:** `SubscriptionStatus` type includes `'trialing'` but it is never set or checked.
- **Required per guide:** 14-day Solo trial, no credit card required.

### GAP-45: No trial fields in workspace model
- **File:** `backend/src/features/workspaces/workspace.types.ts:16-34`
- **Current:** WorkspaceRecord has no `is_trial`, `trial_started_at`, `trial_expires_at`, `trial_extended_once` fields.
- **Required per guide:** `{ is_trial: boolean, trial_started_at: string, trial_expires_at: string, trial_extended_once: boolean }`.

### GAP-46: No trial start endpoint
- **Current:** No API endpoint for starting a trial.
- **Required per guide:** Endpoint to start 14-day Solo trial without credit card.

### GAP-47: No trial expiration logic
- **Current:** No scheduled job or check to expire trials.
- **Required per guide:** Auto-downgrade to Free after 14 days. Email reminders at 3 days and 1 day before expiry.

### GAP-48: No trial extension support
- **Current:** Not implemented.
- **Required per guide:** Optional trial extension requiring credit card.

### GAP-49: No trial UI in frontend
- **Current:** Billing page shows `trialing` as a status badge variant (`info` color) but no trial countdown, trial start button, or trial expiration banner.
- **Required per guide:** Trial countdown visible to user, "Try 14 days free" CTA on upgrade prompts, trial expiration notifications.

---

## 6. Billing / Plans Configuration

### GAP-50: Team plan pricing wrong
- **File:** `backend/src/features/billing/plans.ts:47-59`
- **Current:** Team: `monthly: 19900` ($199/mo), `annual: 191000` ($1,910/yr), `seatsIncluded: 5`, `seatAddonMonthly: 3900` ($39/seat).
- **Required per guide:** Team: $49/seat/month, 2-seat minimum ($98/month), annual: $39/seat/month equivalent.
- **Required config:** `monthly: 4900` (per seat), `annual: 39_00 * 12 = 46800` (per seat/year), `seatsIncluded: 0` (pure per-seat), `minimum_seats: 2`.

### GAP-51: Solo annual pricing wrong
- **File:** `backend/src/features/billing/plans.ts:28`
- **Current:** `annual: 47000` ($470/year = ~$39.17/month equivalent).
- **Required per guide:** $39/month equivalent = $468/year.
- **Discrepancy:** $470 vs $468 ($2/year difference).

### GAP-52: Team seats model is flat, not per-seat
- **File:** `backend/src/features/billing/plans.ts:50`
- **Current:** `seatsIncluded: 5` with `seatAddonMonthly: 3900` for extra seats.
- **Required per guide:** Pure per-seat pricing at $49/seat with 2-seat minimum. No "included seats" concept.

### GAP-53: No seat add/remove API endpoints
- **Current:** `seatsAddOn` field exists in `SubscriptionRecord` but no API endpoint to add or remove seats.
- **Required per guide:** Add seat (+$49/month) and remove seat (-$49/month) endpoints with minimum 2-seat enforcement.

### GAP-54: No downgrade grace period enforcement
- **Current:** `cancelAtPeriodEnd` keeps tier active until period end, but no scheduled job downgrades after period ends.
- **Required per guide:** Automatic downgrade after cancellation period. Also, Team with 1 user gets 14-day grace period.

### GAP-55: No billing failure escalation
- **Current:** Payment failure sets `past_due`. Customer portal allows payment method update. No automatic retry scheduling.
- **Required per guide:** First failure: retry in 24h. Second: retry 48h. Third: pause and downgrade to Free with email at each stage.

### GAP-56: Dodo product IDs for new pricing not configured
- **File:** `backend/src/features/billing/plans.ts:30-33, 54-58`
- **Current:** Product IDs: `pdt_solo_monthly`, `pdt_solo_annual`, `pdt_pro_monthly`, `pdt_pro_annual`, `pdt_team_monthly`, `pdt_team_annual`, `pdt_team_seat_addon`.
- **Required:** Remove `pdt_pro_*`. Update Team product IDs to per-seat products. Add trial product if needed.

---

## 7. Frontend UI Misalignments

### GAP-57: PlanComparison feature values wrong
- **File:** `frontend/src/app/(app)/settings/billing/PlanComparison.tsx:19-29`
- **Current values vs guide requirements:**

| Feature | Current Free | Guide Free | Current Solo | Guide Solo | Current Team | Guide Team |
|---------|-------------|-----------|-------------|-----------|-------------|-----------|
| deals | 25 | 100 | unlimited | unlimited | unlimited | unlimited |
| emailAccounts | 1 | 1 | 3 | 3 | 10 | 5/seat |
| aiProposals | 3 | 0 | 25 | 25 | unlimited | 100/seat |
| voiceMemos | notIncluded | notIncluded | notIncluded | **50/mo** | included | **200/seat** |
| dailyBrief | notIncluded | notIncluded | notIncluded | **included** | included | included |
| seats | 1 | 1 | 1 | 1 | 5+ | **2+ unlimited** |

- **Missing features in comparison:** contacts limit, companies limit, pipelines, workspaces, storage, email retention, slack channels, AI classification, auto-pipeline, AI follow-up drafts, smart reminders, brand voice, custom proposal branding, lead routing, shared pipeline, audit log, API access.

### GAP-58: No usage indicators (X of Y used)
- **Current:** Follow-up usage shown in modal only. Voice usage shown during recording only. No persistent usage display.
- **Required per guide:** Visible usage indicators for all limited resources.

### GAP-59: No limit warning before limit hit
- **Current:** Errors only shown after attempting action that exceeds limit.
- **Required per guide:** Soft warning at 80% usage (e.g., "5 AI proposals remaining this month" at 20/25).

### GAP-60: DailyBriefCard upgrade prompt references Pro
- **File:** `frontend/src/app/(app)/dashboard/DailyBriefCard.tsx:99-116`
- **Current:** Shows upgrade prompt routing to `/settings`. Likely references Pro tier.
- **Required:** Should reference Solo tier.

### GAP-61: VoiceRecorder upgrade prompt references Pro
- **File:** `frontend/src/app/(app)/deals/[id]/VoiceRecorder.tsx:203-216`
- **Current:** Shows tier limit error when status 402.
- **Required:** Should reference Solo tier, not Pro.

### GAP-62: Brand voice page references Solo correctly but no trial CTA
- **File:** `frontend/src/app/(app)/settings/brand-voice/page.tsx:68-94`
- **Current:** Free tier shows read-only with upgrade to billing link.
- **Required:** Should show upgrade modal with "Try 14 days free" CTA.

### GAP-63: ReminderPanel upgrade prompt
- **File:** `frontend/src/app/(app)/dashboard/ReminderPanel.tsx:54-67`
- **Current:** Free tier shows upgrade prompt.
- **Status:** This is correct per guide (Free has no smart reminders). But needs upgrade modal pattern, not inline link.

### GAP-64: Billing page does not show seat management for Team
- **Current:** Billing page shows seat info (`included`, `used`, `addOns`) but no add/remove seat buttons.
- **Required per guide:** Add seat / remove seat controls with pricing impact display.

### GAP-65: No annual billing discount shown as 20%
- **Current:** PlanComparison has annual toggle with "Save" label but no explicit 20% discount callout.
- **Required per guide:** Clear "20% off" or "Save 20%" messaging.

### GAP-66: No pricing page / marketing site pricing
- **Current:** Pricing exists only inside the app at `/settings/billing`.
- **Required per guide:** Full marketing pricing page at `/pricing` with 3 plan cards, seat slider for Team, FAQ section, full feature comparison table.

---

## 8. Workspace Model Gaps

### GAP-67: No seat_count field on workspace
- **File:** `backend/src/features/workspaces/workspace.types.ts:16-34`
- **Current:** Workspace has `tier` but no `seat_count`. Seat info lives in `SubscriptionRecord.seatsIncluded` + `seatsAddOn`.
- **Required per guide:** Workspace should have seat_count for easy reference in limit calculations (e.g., `5 * workspace.seat_count` for Gmail accounts per Team).

### GAP-68: Team users capped at 5 instead of unlimited
- **File:** `backend/src/constants/index.ts:17`
- **Current:** `team: { users: 5 }`
- **Required per guide:** Team: 2+ users, unlimited. No hard cap.

### GAP-69: Gmail tier limits wrong for Team
- **File:** `backend/src/features/integrations/gmail.service.ts:18-23`
- **Current:** `team: Infinity`
- **Required per guide:** Team: 5 per seat (not unlimited).

### GAP-70: Gmail tier limits wrong for Pro (needs removal)
- **File:** `backend/src/features/integrations/gmail.service.ts:21`
- **Current:** `pro: 3`
- **Required:** Remove 'pro' key entirely.

---

## 9. Usage Tracking Gaps

### GAP-71: Voice memo tracking uses minutes, guide uses count
- **File:** `backend/src/features/voice/voiceMemo.service.ts:59-70`
- **Current:** Tracks `minutesUsed` per month with limits of 0/0/60/Infinity.
- **Required per guide:** Track count of voice memos per month: Solo 50/month, Team 200/seat/month.

### GAP-72: No per-seat usage multiplier for Team tier
- **Current:** Proposal quota uses flat TIER_LIMITS value (`Infinity` for team).
- **Required per guide:** Team limits are per-seat: 100 proposals/seat/month, 200 voice memos/seat/month. Requires `limit * seat_count` calculation.

### GAP-73: No proposal quota endpoint for remaining count
- **Current:** `quota.service.ts` only has `checkAndIncrementProposalQuota()` (atomic check+increment). No way to query remaining proposals without attempting to use one.
- **Required per guide:** Frontend needs to show remaining quota. Endpoint like follow-up usage is needed.

### GAP-74: Usage counters don't reset on tier change
- **Current:** Monthly counters use `YYYY-MM` key format and reset by calendar month via TTL.
- **Note:** No logic to reset counters when user upgrades mid-month. This may be acceptable behavior but is worth noting.

---

## 10. Upgrade Trigger UX Gaps

### GAP-75: No upgrade trigger at 101st deal creation
- **Required per guide:** Free user creates 101st active deal → Modal: "You've hit the 100 active deal limit..."
- **Current:** No deal limit exists, so no trigger.

### GAP-76: No upgrade trigger at 1,001st contact
- **Required per guide:** Free user adds 1,001st contact → Modal with upgrade prompt.
- **Current:** No contact limit exists, so no trigger.

### GAP-77: No upgrade trigger at 2nd Gmail account
- **Current:** Backend returns TierLimitError. Frontend may handle this as a generic error.
- **Required per guide:** Specific modal: "Free supports 1 Gmail account. Upgrade to Solo for 3 accounts."

### GAP-78: No upgrade trigger when Solo user clicks "Invite teammate"
- **Required per guide:** Modal: "Team plan starts at $98/month for 2 users. Want to upgrade?"
- **Current:** Returns generic TierLimitError with seat count message.

---

## Appendix A: Current vs Required TIER_LIMITS

### Current (`backend/src/constants/index.ts`)

| Limit | Free | Solo | Pro | Team |
|-------|------|------|-----|------|
| users | 1 | 1 | 2 | 5 |
| proposals | 3 | 25 | 100 | Infinity |
| followups | 0 | 50 | 200 | Infinity |
| voice | false | false | true | true |
| voiceMinutes | 0 | 0 | 60 | Infinity |
| brief | false | false | true | true |
| reminders | false | true | true | true |
| aiReasons | false | false | true | true |

### Required per Guide (3-tier)

| Limit | Free | Solo | Team |
|-------|------|------|------|
| users | 1 | 1 | unlimited (2+ min) |
| active_deals | 100 | unlimited | unlimited |
| total_contacts | 1,000 | unlimited | unlimited |
| companies | 500 | unlimited | unlimited |
| gmail_accounts | 1 | 3 | 5/seat |
| calendar_accounts | 1 | 2 | 3/seat |
| pipelines | 1 | 3 | unlimited |
| workspaces | 1 | 1 | 3 |
| storage_gb | 1 | 10 | 50/seat |
| email_history_days | 90 | unlimited | unlimited |
| slack_channels | 1 | 5 | unlimited |
| ai_proposals_per_month | 0 | 25 | 100/seat |
| voice_memos_per_month | 0 | 50 | 200/seat |
| ai_followup_drafts | 0 | unlimited | unlimited |

### Required Features (boolean gates)

| Feature | Free | Solo | Team |
|---------|------|------|------|
| ai_email_classification | false | true | true |
| auto_built_pipeline | false | true | true |
| ai_follow_up_drafts | false | true | true |
| ai_proposal_generation | false | true | true |
| ai_daily_brief | false | true | true |
| smart_reminders | false | true | true |
| voice_memos | false | true | true |
| brand_voice_tuning | false | true | true |
| multi_pipeline | false | true | true |
| multi_workspace | false | false | true |
| audit_log | false | false | true |
| api_access | false | false | true |
| custom_proposal_branding | false | true | true |
| lead_routing | false | false | true |
| shared_pipeline | false | false | true |
| team_features | false | false | true |

---

## Appendix B: Current vs Required Plan Pricing

### Current (`backend/src/features/billing/plans.ts`)

| Plan | Monthly | Annual | Seats | Addon |
|------|---------|--------|-------|-------|
| Solo | $49 | $470/yr | 1 | $0 |
| Pro | $99 | $950/yr | 2 | $0 |
| Team | $199 | $1,910/yr | 5 | $39/seat |

### Required per Guide

| Plan | Monthly | Annual | Seats | Min Seats |
|------|---------|--------|-------|-----------|
| Solo | $49 | $468/yr ($39/mo) | 1 | N/A |
| Team | $49/seat | $468/seat/yr ($39/seat/mo) | per-seat | 2 ($98/mo min) |

---

## Appendix C: Files Requiring Changes (Complete List)

### Backend — Must Change
1. `backend/src/constants/index.ts` — Remove 'pro', restructure TIER_LIMITS
2. `backend/src/features/billing/plans.ts` — Remove pro plan, update Team pricing
3. `backend/src/features/billing/billing.types.ts` — Remove pro from TIER_ORDER
4. `backend/src/features/billing/billing.schemas.ts` — Remove 'pro' from checkout enum
5. `backend/src/features/billing/billing.service.ts` — Add seat management, trial logic
6. `backend/src/features/billing/dodoEvent.service.ts` — Remove pro references, add trial handling
7. `backend/src/features/admin/admin.schemas.ts` — Remove 'pro'
8. `backend/src/features/admin/admin.service.ts` — Remove 'pro' from tier breakdown
9. `backend/src/features/auth/auth.service.ts` — Remove 'pro' from JWT tier type
10. `backend/src/lib/jwt.ts` — Remove 'pro'
11. `backend/src/features/workspaces/workspace.types.ts` — Add trial fields, seat_count
12. `backend/src/features/workspaces/invite.service.ts` — Update seat limits
13. `backend/src/features/integrations/gmail.service.ts` — Update tier limits, remove 'pro'
14. `backend/src/features/voice/voiceMemo.service.ts` — Change to Solo+ gate, count-based
15. `backend/src/features/voice/voice.repository.ts` — Update for count tracking
16. `backend/src/features/dashboard/dashboard.service.ts` — Change brief/aiReasons to Solo+
17. `backend/src/features/ai/emailClassification.service.ts` — Add Free tier gate
18. `backend/src/features/ai/dealExtraction.service.ts` — Add Free tier gate
19. `backend/src/features/ai/quota.service.ts` — Update proposal limits, fix e-sig gate
20. `backend/src/features/deals/deal.service.ts` — Add active deal limit for Free
21. `backend/src/features/contacts/contact.service.ts` — Add contact limit for Free
22. `backend/src/features/contacts/company.repository.ts` — Add company limit for Free
23. `backend/src/lambdas/api/routes/voice.routes.ts` — Change requireTier('pro') to 'solo'
24. `backend/src/lambdas/api/routes/dashboard.routes.ts` — Change requireTier('pro') to 'solo'
25. `backend/src/lambdas/api/routes/calendar.routes.ts` — Allow Free with limit
26. `backend/src/lambdas/api/routes/extension.routes.ts` — Allow Free tier
27. `backend/src/lambdas/api/routes/apiKey.routes.ts` — Add requireTier('team')
28. `backend/src/features/slack/slack.service.ts` — Allow Free with 1 channel limit
29. `backend/src/features/followup/followupDraft.service.ts` — Update limit (Solo: unlimited)

### Backend — New Files Needed
30. `backend/src/lib/featureGates.ts` — canUseFeature, isWithinLimit, getRemainingQuota
31. `backend/src/lib/pricing.ts` — Centralized PRICING constant
32. Trial start/expiration endpoints and scheduled job

### Frontend — Must Change
33. `frontend/src/lib/authClient.ts` — Remove 'pro' from tier type
34. `frontend/src/app/(app)/settings/billing/PlanComparison.tsx` — 3 tiers, correct values
35. `frontend/src/app/(app)/settings/billing/page.tsx` — Add seat management, trial display
36. `frontend/src/app/(app)/dashboard/DashboardClient.tsx` — Update tier checks
37. `frontend/src/app/(app)/dashboard/DailyBriefCard.tsx` — Reference Solo not Pro
38. `frontend/src/app/(app)/deals/[id]/VoiceRecorder.tsx` — Reference Solo not Pro
39. `frontend/src/app/(app)/dashboard/ReminderPanel.tsx` — Use UpgradeModal pattern
40. `frontend/src/app/(app)/settings/brand-voice/page.tsx` — Use UpgradeModal pattern

### Frontend — New Files Needed
41. `frontend/src/hooks/useFeatureAccess.ts` — Central feature access hook
42. `frontend/src/components/UpgradeModal.tsx` — Reusable upgrade modal
43. `frontend/src/lib/pricing.ts` — PRICING constant and FEATURE_INFO for frontend
44. Trial UI components (countdown, banner, start button)
