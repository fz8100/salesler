# Sprint 16–20 Compliance Audit Report

**Audit Date:** 2026-06-10
**Scope:** Sprints 16, 17, 18, 19, 20 — verified against source code, PLAN.md, feature specification documents, and skills documents
**Total Findings:** 45

---

## Summary by Priority

| Priority | Count | Description |
|----------|-------|-------------|
| P0 | 1 | Critical — security gap, tier enforcement not applied |
| P1 | 16 | High — missing spec-required feature, integration gap, or functional bug |
| P2 | 28 | Medium — missing UI element, spec deviation, type mismatch, or polish item |

**Breakdown by sprint:**

| Sprint | Feature Scope | Findings | P0 | P1 | P2 |
|--------|---------------|----------|----|----|-----|
| Sprint 16 — Brand Voice Tuning | Feature 23 | 7 | 0 | 2 | 5 |
| Sprint 17 — Calendar Integration | Feature 05 | 8 | 0 | 3 | 5 |
| Sprint 18 — Slack Integration | Feature 11 | 7 | 0 | 3 | 4 |
| Sprint 19 — Notifications | Feature 26 | 16 | 0 | 4 | 12 |
| Sprint 20 — Billing & Subscriptions | Feature 25 | 7 | 1 | 4 | 9 |

---

## Sprint 16 — Brand Voice Tuning

**Spec References:** `docs/features/23-brand-voice-tuning.md`, `skills/ai-features/SKILL.md`

### S16.01 — `cacheKey` field missing from BrandVoice data model (P2)

**Spec requirement:** Data model specifies `cacheKey: hash of all above — used for Anthropic prompt cache key` (`docs/features/23-brand-voice-tuning.md` line 159).

**Actual state:** The `BrandVoice` interface at `backend/src/features/workspaces/workspace.types.ts` (lines 5-12) does not include a `cacheKey` field. No hash computation exists anywhere in the codebase. The `shouldCacheBrandVoice` function at `brandVoice.service.ts` (lines 195-200) uses a length heuristic instead.

**Impact:** No mechanism for downstream consumers to quickly detect whether brand voice has changed via a deterministic hash. The PATCH response does return `cacheInvalidatedAt` (timestamp) which partially compensates.

**Fix:** Add a `cacheKey` computed field (SHA-256 hash of all brand voice fields) to the `BrandVoice` type, computed on save.

### S16.02 — Brand voice NOT wired into reminders (Feature 22) (P1)

**Spec requirement:** `docs/features/23-brand-voice-tuning.md` line 94: "All AI features (17, 18, 15, 22) include brand voice in prompts." Feature 22 is the smart reminders system.

**Actual state:** The reminder detector at `backend/src/features/dashboard/reminder.detector.ts` does not import or use brand voice. It generates reminders using static rule-based text templates. There is no AI call and no import of `getBrandVoiceSystemBlock`.

**Impact:** Reminder text is generic and does not reflect the workspace's configured brand voice. Users who configure a casual or friendly tone will still receive formulaic reminder text.

**Fix:** Either add an AI pass to generate/rephrase reminder content using brand voice context, or update the spec to document that reminders use rule-based text.

### S16.03 — Preview endpoint does NOT use streaming SSE (P2)

**Spec requirement:** `POST /api/workspace/brand-voice/preview` specifies `Response: streaming SSE preview text` (line 137).

**Actual state:** Backend controller at `brandVoice.controller.ts` (lines 26-34) awaits the full result and returns JSON. Service at `brandVoice.service.ts` (lines 93-105) uses `anthropic.messages.create()` (not `.stream()`). Frontend uses a standard RTK Query mutation, not an EventSource consumer.

**Impact:** Users must wait for the entire preview to generate before seeing output. Progressive streaming would provide faster perceived response time.

**Fix:** Refactor to use `res.writeHead(200, { 'Content-Type': 'text/event-stream' })` and `anthropic.messages.stream()`. On frontend, switch to EventSource or ReadableStream consumer.

### S16.04 — Permission model restricts editing to owners only; spec says all members should edit (P1)

**Spec requirement:** `docs/features/23-brand-voice-tuning.md` line 110: "All workspace members can edit brand voice."

**Actual state:** `brandVoice.service.ts` line 33-35 (update) and line 131-132 (reset) both check `membership.role !== 'owner'` and throw `AuthorizationError`. Only workspace owners can edit.

**Impact:** Non-owner members cannot configure brand voice settings, contradicting the spec's collaborative intent. Only the single workspace owner can make changes.

**Fix:** Remove the `role !== 'owner'` check, or change to allow `owner` and `admin` roles.

### S16.05 — Free tier UI does not show current tone preset in read-only mode (P2)

**Spec requirement:** "Free: settings UI shows preset only, no editing" (line 106).

**Actual state:** `frontend/src/app/(app)/settings/brand-voice/page.tsx` lines 68-87: The free tier block renders only an upgrade title, description, and CTA button. It does NOT display the current tone preset value ("Professional") in a read-only state.

**Impact:** Free tier users cannot see what brand voice is being used for their AI content. The spec intended a locked "Professional" display.

**Fix:** Add a read-only display of the current tone in the `!canEdit` block.

### S16.06 — Upgrade CTA routes to wrong destination (P2)

**Spec requirement:** Free tier upgrade CTA should route to the billing page.

**Actual state:** `page.tsx` line 80: `router.push('/settings')` routes to generic settings, not `/settings/billing`.

**Impact:** Users clicking upgrade land on the wrong page.

**Fix:** Change to `router.push('/settings/billing')`.

### S16.07 — Frontend `description` type mismatch (required vs optional) (P2)

**Spec requirement:** `description` is optional in both spec and backend (`description?: string`).

**Actual state:** `frontend/src/store/api/settingsApi.ts` line 32: `description: string` is typed as required (not optional). Backend type at `workspace.types.ts` line 7 correctly types it as `description?: string`.

**Impact:** TypeScript type contract is incorrect. Runtime impact is minimal since `BrandVoiceForm` uses `voice?.description ?? ''`.

**Fix:** Change to `description?: string` in the `BrandVoiceData` interface.

---

## Sprint 17 — Calendar Integration

**Spec References:** `docs/features/05-calendar-integration.md`, `docs/screens/20-settings-integrations.md`

### S17.01 — DDB key format deviates from spec (P2)

**Spec requirement:** CalendarEvent entity PK `WORKSPACE#[id]`, SK `EVENT#[date]#[eventId]`.

**Actual state:** PK is `WS#<workspaceId>` and SK is `CAL_EVENT#<userId>#<date>#<eventId>` (`calendar.repository.ts` lines 12-19).

**Impact:** Naming convention deviation. The implementation includes `userId` in SK enabling per-user queries without a GSI — arguably a design improvement.

**Fix:** Update spec to reflect actual key design.

### S17.02 — Integration entity key deviates from spec (P2)

**Spec requirement:** SK `INTEGRATION#CALENDAR#[userId]`.

**Actual state:** SK is `INTEGRATION#google_calendar#<userId>#<email>` (`integration.repository.ts` line 5-7). Includes email to support multiple accounts per user.

**Impact:** Spec deviation but functionally correct.

**Fix:** Update spec to match implementation.

### S17.03 — Prep-Notes endpoint not implemented (P1)

**Spec requirement:** `POST /calendar/events/[eventId]/prep-notes` endpoint to generate AI meeting preparation notes.

**Actual state:** No route, controller method, or service method exists. Grep for `prep.?notes|prepNotes` across backend returns zero matches.

**Impact:** Users cannot generate AI-powered meeting prep notes before scheduled meetings. This is a key AI feature specified in the feature doc.

**Fix:** Implement a `prepNotes` method in `calendar.service.ts` that takes event details and linked deal context, sends to Claude to generate talking points, and returns the result. Add route and controller.

### S17.04 — No meetings section in deal detail page (P1)

**Spec requirement:** Deal detail page should show linked calendar events in a "meetings" section.

**Actual state:** `frontend/src/app/(app)/deals/[id]/page.tsx` has no calendar/meetings section. Sidebar shows Info, Tags, Proposals, and AI Assistant cards only.

**Impact:** Users viewing a deal cannot see which calendar events are linked to it. Deal-centric view of meeting activity is broken.

**Fix:** Create a `DealMeetings.tsx` component that queries calendar events filtered by the deal's linked events.

### S17.05 — No calendar selection UI after OAuth (P2)

**Spec requirement:** Calendar selection UI after OAuth so users can choose which calendars to sync.

**Actual state:** Backend endpoints exist (`GET /calendar/calendars`, `PATCH /calendar/config`), but the frontend `CalendarIntegration.tsx` has no calendar selection UI. RTK Query API has no hooks for `getCalendarCalendars` or `updateCalendarConfig`. User defaults to syncing only the primary calendar with no way to change it.

**Impact:** Users with multiple Google calendars cannot select which ones to sync.

**Fix:** Add RTK Query hooks and calendar selection checkboxes to `CalendarIntegration.tsx`.

### S17.06 — OAuth route paths differ from spec (P2)

**Spec requirement:** `GET /integrations/google-calendar/auth-url` and `GET /integrations/google-calendar/callback`.

**Actual state:** Routes are at `GET /calendar/auth-url` and `GET /calendar/callback` (`app.ts` line 69).

**Impact:** Spec deviation. Ensure Google OAuth console redirect URI matches the actual path.

**Fix:** Update spec or add alias routes.

### S17.07 — Frontend CalendarEvent type mismatch (P2)

**Spec requirement:** Frontend should correctly consume backend event data.

**Actual state:** `CalendarEvent` interface in `integrationsApi.ts` uses `startAt`/`endAt` fields, but backend `CalendarEventRecord` uses `start`/`end`. The `TodaySchedule.tsx` component maps `e.startAt` which would be `undefined` if backend returns `start`.

**Impact:** Potential runtime bug — events may not display correct times.

**Fix:** Align the `CalendarEvent` interface to match backend response shape.

### S17.08 — No linkDeal frontend hook for calendar events (P1)

**Spec requirement:** `POST /calendar/events/[eventId]/link-deal` should be callable from frontend. Users should be able to manually link meetings to deals.

**Actual state:** Backend endpoint exists (`calendar.routes.ts` line 19), but `integrationsApi.ts` has no `linkCalendarEvent` mutation. Only `unlinkCalendarEvent` exists. No frontend component provides UI to manually link.

**Impact:** Users cannot manually link calendar meetings to deals. Only auto-linking (AI > 0.85 confidence) works. If AI misses a match, there is no user override.

**Fix:** Add `linkCalendarEvent` mutation and "Link to Deal" button in TodaySchedule.

---

## Sprint 18 — Slack Integration

**Spec References:** `docs/features/11-slack-integration.md`, `docs/screens/20-settings-integrations.md`

### S18.01 — Slash commands not implemented (P1)

**Spec requirement:** `/salesos deal <name>` (create deal) and `/salesos brief` (get daily brief) slash commands.

**Actual state:** No slash command handler exists. Grep for `slash|salesos` across backend returns zero matches. Webhook handler only handles `url_verification` and `event_callback` types.

**Impact:** Users cannot interact with Salesler from within Slack using slash commands — a key workflow feature.

**Fix:** Add `POST /slack/commands` route with command parser for `deal <name>` and `brief`.

### S18.02 — No AI classification in Slack message ingestion (P1)

**Spec requirement:** AI classifier determines if Slack message is sales-related; creates/updates deals automatically.

**Actual state:** `slack.events.ts` does NOT use any AI classifier. Message matching is purely email-based: look up Slack user email → find matching contact → find open deal. No AI classification step and no automatic deal creation for unmatched messages.

**Impact:** Slack messages from unknown contacts are stored but never classified or turned into deals. Feature relies entirely on pre-existing contact matching.

**Fix:** Integrate the email classification AI to classify Slack messages. Auto-create contacts and deals for sales-relevant messages from unknown senders.

### S18.03 — Reply endpoint path differs from spec (P2)

**Spec requirement:** `POST /inbox/conversations/[id]/reply-slack`.

**Actual state:** Reply is at `POST /slack/reply` (`slack.routes.ts` line 22) with `channelId`, `text`, and `threadTs` in body.

**Impact:** Spec deviation. Current approach maintains Slack domain separation.

**Fix:** Update spec to reflect actual endpoint.

### S18.04 — No reply-to-Slack UI in deal timeline (P1)

**Spec requirement:** Reply to Slack messages from deal timeline.

**Actual state:** `DealTimeline.tsx` shows "Draft Reply" buttons only for `email_received` and `email_sent` types. No handling for `slack_received` type. No RTK Query hook for Slack reply exists in `inboxApi.ts` or `dealsApi.ts`.

**Impact:** Users cannot reply to Slack messages from the deal timeline. They must switch to Slack to respond, breaking the unified inbox experience.

**Fix:** Add `slack_received`/`slack_sent` to DealTimeline filter, add "Reply in Slack" button, and add `replySlack` mutation.

### S18.05 — No explicit rate limiting for Slack API calls (P2)

**Spec requirement:** Respect Slack's rate limits (Tier 3: 50+ per minute).

**Actual state:** `slack.api.ts` has no retry logic, backoff, or `Retry-After` header handling. The `slackFetch` function throws on non-OK responses without detecting 429 status.

**Impact:** High-volume message processing could hit Slack rate limits with unhandled failures.

**Fix:** Add retry logic with `Retry-After` header detection and exponential backoff.

### S18.06 — Token encryption uses local AES, not KMS (P2)

**Spec requirement:** Token storage encrypted via KMS.

**Actual state:** `backend/src/lib/crypto.ts` uses local AES-256-GCM with `MASTER_ENCRYPTION_KEY` from environment variables. No KMS SDK usage.

**Impact:** Encryption is strong (AES-256-GCM) but lacks KMS features: key rotation, audit logging, and HSM backing. Master key is a plain env var.

**Fix:** Either use KMS Envelope Encryption or document compensating controls.

### S18.07 — Slack integration entity key pattern mismatch (P2)

**Spec requirement:** Specific DDB key pattern for Slack integration.

**Actual state:** Uses generic `IntegrationRecord` with SK `INTEGRATION#slack#<userId>#<email>` where email is `<teamId>@slack`.

**Impact:** Naming convention deviation but functionally correct.

**Fix:** Update spec to match.

---

## Sprint 19 — Notifications

**Spec References:** `docs/features/26-notifications.md`

### S19.01 — Missing `iconUrl` field from notification entity (P2)

**Spec requirement:** Notification entity should include `iconUrl` field.

**Actual state:** `notification.types.ts` lines 36-50 define `NotificationRecord` with no `iconUrl` field. Frontend uses a client-side icon map (`notificationIcons.ts`) keyed by type instead.

**Impact:** Cannot display server-provided icons (e.g., user avatars). Client-side mapping works for standard types but lacks flexibility.

**Fix:** Add optional `iconUrl?: string` to `NotificationRecord`.

### S19.02 — Missing GSI6 for unread filter (P2)

**Spec requirement:** GSI6 for efficient unread notification queries.

**Actual state:** `notification.repository.ts` uses `FilterExpression` on main table query instead of a GSI. No GSI6 exists.

**Impact:** Unread queries scan all notifications per user and filter in DDB. At scale, this wastes read capacity.

**Fix:** Create GSI6 with appropriate PK/SK for unread items only.

### S19.03 — Push subscription SK naming deviation (P2)

**Spec requirement:** `USER#<userId> / PUSH_SUBSCRIPTION#<endpoint>`.

**Actual state:** Uses `PUSH_SUB#<endpointHash>` — abbreviated prefix, keyed by hash not raw endpoint.

**Impact:** Spec deviation. Using hashed endpoint is better practice since endpoints can be very long URLs.

**Fix:** Update spec to match implementation.

### S19.04 — Missing `POST /notifications/unsubscribe` endpoint (P1)

**Spec requirement:** One-click email unsubscribe endpoint accepting a signed token.

**Actual state:** No route, controller, or service exists for unsubscribe. Notification email template links to settings page but has no one-click token.

**Impact:** Users cannot unsubscribe from notification emails with a single click. May violate CAN-SPAM and GDPR requirements (RFC 8058 List-Unsubscribe-Post).

**Fix:** Implement `POST /notifications/unsubscribe` with signed JWT/HMAC token. Add `List-Unsubscribe` headers to all notification emails.

### S19.05 — `deal.auto_created` event does not trigger notification dispatch (P1)

**Spec requirement:** Notification dispatcher should be triggered by `deal.auto_created` events.

**Actual state:** `dealExtraction.service.ts` publishes a `deal.auto_created` realtime event but does NOT call `dispatchNotification()`. The `deal_auto_created` type exists in `notification.types.ts` with default preferences but is never dispatched.

**Impact:** Users never receive notifications when deals are auto-created from email classification.

**Fix:** Call `dispatchNotification({ type: 'deal_auto_created', ... })` after deal creation in `dealExtraction.service.ts`.

### S19.06 — `reminder.due` event does not trigger notification dispatch (P1)

**Spec requirement:** Notification dispatcher should be triggered by `reminder.due` events.

**Actual state:** `reminder.detector.ts` creates reminder records but never calls `dispatchNotification()`. The `smart_reminder` type exists but is never dispatched.

**Impact:** Users never receive notifications when smart reminders are due, defeating the purpose of the reminder system.

**Fix:** Call `dispatchNotification({ type: 'smart_reminder', ... })` after creating a reminder.

### S19.07 — `daily_brief.ready` event does not trigger notification dispatch (P1)

**Spec requirement:** Notification dispatcher should be triggered by `daily_brief.ready` events.

**Actual state:** `brief.generator.ts` generates briefs but never calls `dispatchNotification()`. The `daily_brief` type exists but is never dispatched.

**Impact:** Users do not receive in-app notifications when their daily brief is ready. They must manually check the dashboard.

**Fix:** Call `dispatchNotification({ type: 'daily_brief', ... })` after generating the brief.

### S19.08 — Missing notification types from spec (P2)

**Spec requirement:** Types should include: `member_invited`, `deal_assignment`, `action_items_extracted`, `ai_quota_warning`, `trial_ending`, `product_updates`, `workspace_removal`.

**Actual state:** `notification.types.ts` defines 14 types. Missing from the union: `member_invited`, `deal_assignment`, `action_items_extracted`, `ai_quota_warning`, `trial_ending`, `product_updates`, `workspace_removal`.

**Impact:** Several notification categories from the spec cannot be dispatched. Team Activity, AI Outputs, System, and Marketing categories are incomplete.

**Fix:** Add missing types to `NotificationType`, add defaults to `DEFAULT_PREFERENCES`, and wire dispatch calls.

### S19.09 — Frontend API type mismatch for notification fields (P2)

**Spec requirement:** Frontend should correctly consume backend notification data.

**Actual state:** `notificationsApi.ts` defines `NotificationItem` with `id` (not `notificationId`), `entityId`, and `entityType` fields. Backend returns `notificationId`, `linkUrl`, and `metadata`. The `n.id` reference would be `undefined` if backend returns `notificationId`.

**Impact:** `notificationId` may be undefined, breaking mark-as-read and list rendering keys.

**Fix:** Update `NotificationItem` interface to match backend response shape.

### S19.10 — NotificationPreferences frontend type mismatch (P2)

**Spec requirement:** Frontend preferences type should match backend shape.

**Actual state:** `NotificationPreferences` in `notificationsApi.ts` defines `email: boolean` (should be `'realtime' | 'digest' | 'off'`) and `quietHours` with `from: string` / `to: string` (should be `startHour: number` / `endHour: number` / `timezone: string`). Settings page compensates with runtime mapping.

**Impact:** Type safety lost at API boundary. Runtime mapping is fragile.

**Fix:** Update interface to match backend shape.

### S19.11 — Missing service worker for push notifications (P1)

**Spec requirement:** Push notifications require a registered service worker to handle `push` events in the background.

**Actual state:** No `sw.js` or `service-worker.js` exists in `frontend/public/` or anywhere in the frontend. `pushNotifications.ts` calls `navigator.serviceWorker.ready` but no service worker is registered.

**Impact:** Push notifications will not display when the browser tab is closed or in the background. Subscriptions are created but incoming `push` events have no handler.

**Fix:** Create `public/sw.js` handling `push` events (`showNotification`) and `notificationclick` events. Register in root layout.

### S19.12 — Missing notification sound audio file (P2)

**Spec requirement:** Notification sound should play when enabled.

**Actual state:** `NotificationBell.tsx` references `/sounds/notification.mp3`, but no `sounds/` directory or `notification.mp3` file exists in `frontend/public/`.

**Impact:** Sound playback fails silently. Users who enable sounds hear nothing.

**Fix:** Add a `notification.mp3` audio file to `frontend/public/sounds/`.

### S19.13 — Email notifications sent from generic address (P2)

**Spec requirement:** Sent from `notifications@product.com`.

**Actual state:** All emails use the same `FROM_EMAIL` env var. No notification-specific sender address.

**Impact:** Notification emails are indistinguishable from auth emails for user filtering.

**Fix:** Add `NOTIFICATION_FROM_EMAIL` env var and use it for notification/digest emails.

### S19.14 — No per-type email templates or plain-text fallback (P2)

**Spec requirement:** HTML + text templates per notification type.

**Actual state:** A single generic `notification()` template is used for all types. No type-specific templates. No plain-text (`Text`) body in `SendEmailCommand`.

**Impact:** All notification emails look identical. Missing plain-text fallback may affect deliverability.

**Fix:** Create per-type templates for critical types. Add `Text` body for accessibility.

### S19.15 — Deal close dispatches wrong notification types (P2)

**Spec requirement:** Deal close should dispatch appropriate notification types.

**Actual state:** `deal.service.ts` dispatches `proposal_signed` for won deals and `deal_slipping` for lost deals. Neither is semantically correct — `deal_won` and `deal_lost` would be appropriate but don't exist in `NotificationType`.

**Impact:** Misleading notification types. A lost deal shows as "deal slipping," a won deal as "proposal signed."

**Fix:** Add `deal_won`/`deal_lost` to `NotificationType` and use correct types.

### S19.16 — Digest frequency not configurable per category (P2)

**Spec requirement:** Digest frequency per category (realtime/daily/weekly/off).

**Actual state:** `EmailFrequency` supports `'realtime' | 'digest' | 'off'` — no `weekly` option. Digest processor runs hourly and drains ALL pending items regardless of daily vs. weekly preference.

**Impact:** No differentiation between daily and weekly digest frequency.

**Fix:** Add `'weekly'` to `EmailFrequency` and add interval check logic in digest processor.

---

## Sprint 20 — Billing & Subscriptions (Dodo)

**Spec References:** `docs/features/25-billing-dodo.md`, `docs/screens/21-settings-billing.md`

### S20.01 — `requireTier` middleware not applied to any API route (P0)

**Spec requirement:** `requireTier(tier)` middleware should be applied to all AI endpoints, team-size checks, and paid-only features.

**Actual state:** The `requireTier` middleware exists at `backend/src/lambdas/api/middleware/requireTier.ts` but is NOT imported or applied in any route file. Grep for `requireTier` across all route files returns zero matches. The only usage is a local inline function in `slack.service.ts`.

**Impact:** **CRITICAL SECURITY GAP.** Any workspace on the Free tier can access paid-only features (AI proposals, voice memos, follow-ups) by calling the API directly, bypassing frontend-only restrictions. Tier enforcement currently relies solely on service-level `TierLimitError` throws in individual service files.

**Fix:** Apply `requireTier('solo')` or appropriate tier to all paid-only routes: proposals, follow-up, voice, dashboard/brief, and calendar routes.

### S20.02 — Webhook route path diverges from spec (P2)

**Spec requirement:** Webhook endpoint at `POST /webhooks/dodo`.

**Actual state:** Webhook is at `POST /billing/webhook` (`billing.routes.ts` line 18, mounted as `/billing` in `app.ts`). The `serverless.yml` has a commented-out separate `webhooks` Lambda.

**Impact:** Dodo dashboard must use `/billing/webhook` not `/webhooks/dodo`. Functional but deviates from spec.

**Fix:** Update spec or add alias route.

### S20.03 — Webhook event types do not match spec names (P1)

**Spec requirement:** Handle `subscription.created`, `subscription.updated`, `subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, `customer.updated`.

**Actual state:** `dodoEvent.service.ts` handles different event names matching actual Dodo API: `subscription.active`, `subscription.renewed`, `subscription.cancelled`, `payment.succeeded`, `payment.failed`, etc. **`customer.updated` is completely missing** — not handled at all.

**Impact:** The implementation correctly uses Dodo's actual event names (spec used generic names). However, `customer.updated` is absent, so payment method changes from the Dodo portal are not synced.

**Fix:** Update spec to match Dodo's event names. Add `customer.updated` handler.

### S20.04 — Missing `seatCount` parameter in checkout schema (P2)

**Spec requirement:** `POST /billing/checkout { tier, seatCount?, billingCycle, successUrl, cancelUrl }`.

**Actual state:** Checkout schema only accepts `tier` and `billingCycle`. No `seatCount`, `successUrl`, or `cancelUrl`. Success URL is hardcoded.

**Impact:** Team tier checkout always creates base subscription with no extra seats. Extra seats cannot be purchased at checkout.

**Fix:** Add optional `seatCount` for Team tier.

### S20.05 — Missing `prorationAmount` in change-cycle response (P2)

**Spec requirement:** `POST /billing/change-cycle` response should include `prorationAmount`.

**Actual state:** Response returns only `{ billingCycle, nextChargeAt }`.

**Impact:** Users cannot see proration credit or charge when switching billing cycle.

**Fix:** Read proration from Dodo API response and include in return.

### S20.06 — Missing `payload` field in webhook event record (P2)

**Spec requirement:** Idempotency record should include `payload` (compressed) for debugging/retry.

**Actual state:** `WebhookEventRecord` stores only `eventId`, `eventType`, `processed`, and `expiresAt`. No payload.

**Impact:** If webhook processing fails midway after claim, there is no stored payload to retry from. Debugging webhook issues is harder.

**Fix:** Add `payload` field to `WebhookEventRecord` and store serialized payload in `claimWebhookEvent`.

### S20.07 — `DODO_BUSINESS_ID` not passed through `serverless.yml` environment (P1)

**Spec requirement:** Webhook handler validates `business_id` against `env.DODO_BUSINESS_ID`.

**Actual state:** `env.ts` defines `DODO_BUSINESS_ID` as optional. `serverless.yml` does NOT include it in environment variables — only `DODO_API_KEY` and `DODO_WEBHOOK_SECRET` are passed.

**Impact:** In Lambda, `DODO_BUSINESS_ID` is always undefined. Business ID validation at `dodoEvent.service.ts` line 55 silently skips. Webhooks from any Dodo business would be accepted (though HMAC still provides protection).

**Fix:** Add `DODO_BUSINESS_ID` to `serverless.yml` environment section and make non-optional for production.

### S20.08 — Duplicate/legacy subscription repository in workspaces module (P1)

**Spec requirement:** Single source of truth for subscription data.

**Actual state:** TWO subscription repositories exist:
1. `backend/src/features/billing/billing.repository.ts` (Sprint 20 — full-featured with GSIs)
2. `backend/src/features/workspaces/subscription.repository.ts` (legacy — simpler, no GSIs, no Dodo fields)

The legacy repository is **actively used** by `invite.service.ts`, `workspace.service.ts`, and `workspace.bootstrap.ts`. Both write to the same DDB item (`WS#<id>` / `SUBSCRIPTION`) with different field sets.

**Impact:** Workspace bootstrap creates records without Dodo fields. Billing module later overwrites with full record. Reads via legacy repo miss Dodo fields. The two codepaths are fragile and could diverge.

**Fix:** Consolidate to a single subscription repository. Have legacy callers import from `billing.repository` or create shared abstraction.

### S20.09 — Invoice GSI uses GSI10 instead of spec's GSI5 (P2)

**Spec requirement:** `GSI5: PK WS#<workspaceId>, SK INVOICE_DATE#<date>`.

**Actual state:** Uses `GSI10` with `GSI10PK`/`GSI10SK`.

**Impact:** Functional but GSI name differs from spec.

**Fix:** Update spec to reflect GSI10.

### S20.10 — No frontend change-cycle UI component (P2)

**Spec requirement:** Users should be able to switch billing cycle (monthly ↔ annual).

**Actual state:** Backend endpoint is fully implemented. Frontend `PlanComparison.tsx` has monthly/annual toggle but only for new subscriptions. No UI to switch an existing subscription's cycle. No grep match for `changeCycle` in frontend.

**Impact:** Existing subscribers cannot switch billing cycle via UI. Must cancel and re-subscribe.

**Fix:** Add "Switch to Annual (save 20%)" button in current plan card for active paid subscriptions.

### S20.11 — Missing Team Seat product configuration (P2)

**Spec requirement:** Team Seat ($39/mo) as a separate Dodo product.

**Actual state:** `plans.ts` defines `seatAddonMonthly: 3900` as a display value, but no separate Dodo product ID for seat add-ons. No checkout flow for purchasing additional seats.

**Impact:** Seat add-on price is tracked for display only. No actual mechanism to purchase extra seats through Dodo.

**Fix:** Create Team Seat product in Dodo dashboard and add product ID to plans config.

### S20.12 — Billing email notifications not implemented (P2)

**Spec requirement:** Billing emails: Welcome, Receipt, Failed payment, Payment recovered, Cancellation confirmation, Subscription ended, Tier changed, Annual renewal reminder.

**Actual state:** No billing-specific email templates. Webhook handlers do not send any emails. Only `billing_failure` exists as an in-app notification type.

**Impact:** Users rely solely on Dodo's built-in emails (which may not match app branding).

**Fix:** Create SES templates for key billing events and trigger from webhook handlers.

### S20.13 — Frontend invoice field mapping mismatch (P2)

**Spec requirement:** Invoice records have `date`, `periodStart`, `periodEnd` fields.

**Actual state:** `InvoiceList.tsx` maps using `inv.createdAt` for date, periodStart, and periodEnd. Backend returns `date`, `periodStart`, and `periodEnd` (not `createdAt`). RTK Query `Invoice` type defines `createdAt` instead of `date`.

**Impact:** Invoice dates display incorrectly. Period range columns all show the same value.

**Fix:** Update `Invoice` interface and `InvoiceList.tsx` to use correct field names.

### S20.14 — `FROM_EMAIL` not configured in `serverless.yml` (P1)

**Spec requirement:** Email sender address available in Lambda environment.

**Actual state:** `FROM_EMAIL` is optional in `env.ts` but NOT included in `serverless.yml` environment section.

**Impact:** All email sending would use a fallback or fail if `FROM_EMAIL` is not set elsewhere in the Lambda config.

**Fix:** Add `FROM_EMAIL: ${env:FROM_EMAIL}` to `serverless.yml` environment variables.

---

## Resolution Priority Matrix

### Immediate (P0) — 1 item

| ID | Sprint | Finding | Effort |
|----|--------|---------|--------|
| S20.01 | 20 | `requireTier` middleware not applied to any route | Low |

### High Priority (P1) — 16 items

| ID | Sprint | Finding | Effort |
|----|--------|---------|--------|
| S16.02 | 16 | Brand voice not wired into reminders | Medium |
| S16.04 | 16 | Owner-only permission, spec says all members | Low |
| S17.03 | 17 | Prep-Notes endpoint not implemented | Medium |
| S17.04 | 17 | No meetings section in deal detail | Medium |
| S17.08 | 17 | No linkDeal frontend hook for calendar | Low |
| S18.01 | 18 | Slash commands not implemented | High |
| S18.02 | 18 | No AI classification in Slack messages | High |
| S18.04 | 18 | No reply-to-Slack UI in deal timeline | Medium |
| S19.04 | 19 | Missing unsubscribe endpoint (compliance) | Medium |
| S19.05 | 19 | deal.auto_created not dispatching notifications | Low |
| S19.06 | 19 | reminder.due not dispatching notifications | Low |
| S19.07 | 19 | daily_brief.ready not dispatching notifications | Low |
| S19.11 | 19 | Missing service worker for push | Medium |
| S20.03 | 20 | customer.updated webhook handler missing | Low |
| S20.07 | 20 | DODO_BUSINESS_ID not in serverless.yml | Trivial |
| S20.08 | 20 | Duplicate subscription repositories | Medium |
| S20.14 | 20 | FROM_EMAIL not in serverless.yml | Trivial |

### Medium Priority (P2) — 28 items

| ID | Sprint | Finding | Effort |
|----|--------|---------|--------|
| S16.01 | 16 | Missing cacheKey field | Low |
| S16.03 | 16 | Preview not using streaming SSE | Medium |
| S16.05 | 16 | Free tier no read-only tone display | Low |
| S16.06 | 16 | Upgrade CTA wrong route | Trivial |
| S16.07 | 16 | Frontend description type mismatch | Trivial |
| S17.01 | 17 | DDB key format spec deviation | Trivial |
| S17.02 | 17 | Integration entity key deviation | Trivial |
| S17.05 | 17 | No calendar selection UI | Medium |
| S17.06 | 17 | OAuth route path deviation | Trivial |
| S17.07 | 17 | Frontend CalendarEvent type mismatch | Low |
| S18.03 | 18 | Reply endpoint path deviation | Trivial |
| S18.05 | 18 | No Slack API rate limiting | Medium |
| S18.06 | 18 | AES not KMS for token encryption | Medium |
| S18.07 | 18 | Slack entity key pattern mismatch | Trivial |
| S19.01 | 19 | Missing iconUrl on notification entity | Low |
| S19.02 | 19 | Missing GSI6 for unread filter | Medium |
| S19.03 | 19 | Push subscription SK naming | Trivial |
| S19.08 | 19 | Missing 7 notification types | Medium |
| S19.09 | 19 | Frontend NotificationItem type mismatch | Low |
| S19.10 | 19 | Frontend Preferences type mismatch | Low |
| S19.12 | 19 | Missing notification sound file | Trivial |
| S19.13 | 19 | Email sender not notifications@ | Low |
| S19.14 | 19 | No per-type email templates | Medium |
| S19.15 | 19 | Deal close dispatches wrong types | Low |
| S19.16 | 19 | Digest frequency not configurable | Low |
| S20.02 | 20 | Webhook route path deviation | Trivial |
| S20.04 | 20 | Missing seatCount in checkout | Low |
| S20.05 | 20 | Missing prorationAmount in response | Low |
| S20.06 | 20 | Missing payload in webhook record | Low |
| S20.09 | 20 | Invoice GSI numbering deviation | Trivial |
| S20.10 | 20 | No change-cycle frontend UI | Medium |
| S20.11 | 20 | Missing Team Seat product config | Low |
| S20.12 | 20 | Billing email notifications missing | Medium |
| S20.13 | 20 | Frontend invoice field mapping bug | Low |

---

## Correctly Implemented (No Action Required)

### Sprint 16
- BrandVoice data model on workspace record with correct fields
- Tone enum with 5 presets (professional, friendly, casual, formal, custom)
- Validation schemas (500-char description, 3x 2000-char samples)
- All 4 API endpoints (GET, PATCH, preview, reset) with routes
- Custom tone fallback to Professional when description empty
- Free tier backend gate (AuthorizationError on update/reset)
- Brand voice wired into proposals (proposalGeneration.service.ts, proposalEdit.service.ts)
- Brand voice wired into follow-up drafts (followupDraft.service.ts)
- Brand voice wired into daily brief (brief.generator.ts)
- Prompt caching for brand voice block (cache_control: ephemeral)
- Frontend settings page with sidebar nav item
- RTK Query API with all 4 hooks and tag invalidation
- Auto-save on blur with 1s debounce
- Character counters on description and sample textareas
- Industry dropdown with 6 options
- Reset to default with confirmation dialog
- Saved indicator with auto-hide

### Sprint 17
- Google OAuth flow with PKCE (SHA-256 code challenge/verifier)
- State nonce with TTL and single-use validation
- Calendar sync scheduled Lambda every 15 minutes
- Incremental sync with syncToken and 410 Gone fallback
- AI classification with Haiku (structured output, 0.85 confidence threshold)
- Auto-linking meetings to deals via attendee email matching
- CalendarEvent entity in DDB with full CRUD
- Integration entity with encrypted credentials (AES-256-GCM)
- Calendar config endpoints (status, calendars, config, disconnect, events)
- Frontend CalendarIntegration card with connect/disconnect
- Dashboard TodaySchedule widget with event list

### Sprint 18
- Slack OAuth flow with CSRF protection (state nonce, single-use)
- Webhook signature verification (HMAC SHA-256, timing-safe comparison, 5-min tolerance)
- Raw body preservation for signature verification
- Message ingestion pipeline (filter bots, filter internal, contact match, activity creation)
- Channel selection (list, toggle monitoring, auto-monitor Slack Connect)
- Reply to Slack (chat.postMessage with thread support, workspace authorization)
- Token encryption (AES-256-GCM)
- Slack notification delivery (Block Kit messages for deal events)
- Frontend Slack integration card with connect/disconnect, channel toggles, notification config
- Tier gating (free tier disabled with upgrade prompt)
- Owner-only enforcement on connection
- Disconnect cleanup (mark disconnected, delete channels, clear credentials)

### Sprint 19
- Notification entity with correct PK/SK pattern and 90-day TTL
- Reverse timestamp for newest-first ordering
- Idempotency key support for deduplication
- Multi-channel dispatcher (in-app, push, email) with preference check
- Quiet hours enforcement with timezone-aware calculation
- Critical types (billing_failure, security_alert) cannot be muted
- Push notification service with web-push and VAPID
- Push subscription storage in DDB with expired endpoint cleanup
- Bell icon in topbar with unread badge (capped at 99+)
- Notification dropdown with all/unread tabs
- Mark read on click, mark all read button
- Full notifications page with pagination
- Real-time WebSocket updates for new notifications
- Notification sound support (with preference check)
- Icons per notification type (15 types + default)
- Push permission prompt with 30-day cooldown
- Push preferences in settings
- All 5 API endpoints (list, mark read, mark all read, get prefs, update prefs)
- RTK Query API with proper tag invalidation
- Per-workspace preferences
- Digest enqueue/drain with TTL
- Scheduled digest processor

### Sprint 20
- Subscription entity in DDB with correct PK/SK and all fields
- GSI3 (Dodo customer lookup) and GSI4 (Dodo subscription lookup)
- Checkout endpoint creating Dodo session with product cart
- Webhook HMAC signature verification via Dodo SDK
- Webhook idempotency with conditional PutItem
- Invoice entity with chronological GSI
- Cancel/reactivate flow with local-first + rollback
- Portal session endpoint
- Change billing cycle endpoint
- Daily reconciliation job (DDB vs Dodo API comparison)
- requireTier middleware implementation (exists, just not applied)
- Owner-only access control on all billing endpoints
- Product ID configuration (Solo, Pro, Team with monthly/annual)
- Frontend billing page (plan display, upgrade, cancel, invoices)
- RTK Query billing API hooks
- Real-time tier change via EventBridge events
- Post-checkout token refresh for immediate tier reflection
