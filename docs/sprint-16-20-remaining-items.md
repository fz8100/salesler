# Sprint 16–20 Remaining Items

**Created:** 2026-06-10
**Context:** After applying all code-level fixes from `sprint-16-20-audit-gaps.md`, the items below remain. They require external setup, infrastructure changes, content creation, or spec-only updates that cannot be resolved with code changes alone.

---

## Items Requiring External Setup / Infrastructure

### S19.14 — Per-type email templates with plain-text fallback (P2)

**Sprint:** 19 — Notifications
**Spec requirement:** HTML + plain-text email templates per notification type.

**Current state:** A single generic `notification()` template in `ses.ts` is used for all notification types. No type-specific templates exist. The `SendEmailCommand` does not include a `Text` body for plain-text fallback.

**What's needed:**
- Design and create distinct email templates for high-value notification types: `deal_won`, `deal_lost`, `proposal_viewed`, `proposal_signed`, `deal_auto_created`, `smart_reminder`, `billing_failure`, `security_alert`
- Add plain-text (`Text`) body to all `SendEmailCommand` calls for accessibility and deliverability
- Template content decisions (copy, layout, branding) require product/design input

**Suggested approach:** Add a template registry in `ses.ts` keyed by `NotificationType`. Each entry provides an `html()` and `text()` function. The notification dispatcher selects the template by type, falling back to the generic template for types without a dedicated one.

---

### S20.12 — Billing email notifications via SES (P2)

**Sprint:** 20 — Billing & Subscriptions
**Spec requirement:** Branded billing emails for: Welcome, Receipt, Failed payment, Payment recovered, Cancellation confirmation, Subscription ended, Tier changed, Annual renewal reminder.

**Current state:** Webhook handlers in `dodoEvent.service.ts` process subscription lifecycle events but do not send any emails. Only `billing_failure` exists as an in-app notification type. Users rely on Dodo Payments' built-in transactional emails, which may not match Salesler branding.

**What's needed:**
- Create SES email templates for each billing event type (8 templates)
- Wire template dispatch into the appropriate webhook handler cases in `dodoEvent.service.ts`
- Template content (copy, legal text, branding) requires product/design input
- Consider whether to use SES Templates (managed in AWS console) or inline HTML templates in code

**Suggested approach:** Add billing-specific templates to `ses.ts` under `sesService.templates.billing*`. Trigger from webhook handlers after the DDB update succeeds.

---

### S20.11 — Team Seat add-on product in Dodo (P2)

**Sprint:** 20 — Billing & Subscriptions
**Spec requirement:** Team Seat ($39/mo) as a separate purchasable Dodo product for adding extra seats beyond the included 5.

**Current state:** Code-side preparation is complete:
- `plans.ts` defines `seatAddonMonthly: 3900` on the team plan
- `PlanConfig.dodoProductId.seatAddon` field exists with placeholder value `'pdt_team_seat_addon'`
- `getTierByProductId()` includes seat addon lookups

**What's needed:**
- Create the "Team Seat Add-on" product in the Dodo Payments dashboard ($39/month, recurring)
- Copy the real product ID and replace `'pdt_team_seat_addon'` in `plans.ts`
- Implement a checkout flow for purchasing additional seats (frontend UI + backend endpoint to add seat addon items to an existing subscription)
- Handle seat addon webhook events (quantity changes, cancellations)

---

### S18.06 — Token encryption uses local AES, not KMS (P2)

**Sprint:** 18 — Slack Integration
**Spec requirement:** OAuth token storage encrypted via AWS KMS.

**Current state:** `backend/src/lib/crypto.ts` uses local AES-256-GCM with `MASTER_ENCRYPTION_KEY` from environment variables. Encryption is cryptographically strong but lacks KMS features: automatic key rotation, CloudTrail audit logging, and HSM backing. The master key is a plain environment variable.

**What's needed:**
- Evaluate whether to migrate to KMS Envelope Encryption (encrypt data key with KMS, use data key for AES) or document compensating controls
- If migrating: add `@aws-sdk/client-kms` dependency, create KMS key in AWS, update IAM policies in `serverless.yml`, implement envelope encryption in `crypto.ts`
- If not migrating: document that local AES-256-GCM with env-var master key is an accepted trade-off, and add key rotation procedures

**Note:** This affects all encrypted credentials (Slack tokens, Google OAuth tokens). Migration requires re-encrypting existing stored tokens.

---

### S19.02 — GSI6 for efficient unread notification queries (P2)

**Sprint:** 19 — Notifications
**Spec requirement:** GSI6 for efficient unread notification queries.

**Current state:** GSI6 already exists in the DynamoDB table (created by `create-table.ts` which provisions GSI1–GSI10). However, `notification.repository.ts` queries the main table with a `FilterExpression` to find unread notifications instead of using a dedicated GSI.

**What's needed:**
- Decide on GSI6 key schema for unread notifications (e.g., `GSI6PK = USER#<userId>`, `GSI6SK = UNREAD#<reverseTimestamp>`)
- Update `notification.repository.ts` to populate GSI6 keys on notification creation (set GSI6PK/SK) and remove them on mark-as-read (delete GSI6PK/SK)
- Update unread queries to use GSI6 index instead of FilterExpression
- This is a performance optimization — current approach works correctly but wastes read capacity at scale

---

## Spec-Only Updates (Documentation)

These items are deviations between the specification documents and the actual implementation. The implementation is functionally correct (often an improvement over the spec). Resolution is to update the spec documents to match reality.

### S17.01 — DDB key format deviation for CalendarEvent (P2)

**Sprint:** 17 — Calendar Integration
**Spec says:** `PK: WORKSPACE#[id]`, `SK: EVENT#[date]#[eventId]`
**Actual:** `PK: WS#<workspaceId>`, `SK: CAL_EVENT#<userId>#<date>#<eventId>`

**Resolution:** Update spec. Including `userId` in SK enables per-user queries without a GSI, which is a design improvement.

---

### S17.02 — Integration entity key deviation (P2)

**Sprint:** 17 — Calendar Integration
**Spec says:** `SK: INTEGRATION#CALENDAR#[userId]`
**Actual:** `SK: INTEGRATION#google_calendar#<userId>#<email>`

**Resolution:** Update spec. Including email supports multiple accounts per user.

---

### S17.06 — OAuth route paths differ from spec (P2)

**Sprint:** 17 — Calendar Integration
**Spec says:** `GET /integrations/google-calendar/auth-url` and `GET /integrations/google-calendar/callback`
**Actual:** `GET /calendar/auth-url` and `GET /calendar/callback`

**Resolution:** Update spec. Ensure Google OAuth console redirect URI matches the actual path (`/calendar/callback`).

---

### S18.03 — Slack reply endpoint path deviation (P2)

**Sprint:** 18 — Slack Integration
**Spec says:** `POST /inbox/conversations/[id]/reply-slack`
**Actual:** `POST /slack/reply` with `channelId`, `text`, and `threadTs` in body

**Resolution:** Update spec. Current approach maintains Slack domain separation from inbox routes.

---

### S18.07 — Slack integration entity key pattern deviation (P2)

**Sprint:** 18 — Slack Integration
**Spec says:** Specific DDB key pattern for Slack integration.
**Actual:** Uses generic `IntegrationRecord` with `SK: INTEGRATION#slack#<userId>#<teamId>@slack`

**Resolution:** Update spec. Reusing the generic `IntegrationRecord` pattern is consistent with calendar integration.

---

### S19.03 — Push subscription SK naming deviation (P2)

**Sprint:** 19 — Notifications
**Spec says:** `SK: PUSH_SUBSCRIPTION#<endpoint>`
**Actual:** `SK: PUSH_SUB#<endpointHash>`

**Resolution:** Update spec. Using a hashed endpoint is better practice since push endpoints can be very long URLs that would exceed DDB's 1024-byte SK limit.

---

### S20.02 — Webhook route path deviation (P2)

**Sprint:** 20 — Billing & Subscriptions
**Spec says:** `POST /webhooks/dodo`
**Actual:** `POST /billing/webhook`

**Resolution:** Update spec. Ensure Dodo dashboard webhook URL is configured to `/billing/webhook`. The `serverless.yml` has a commented-out separate `webhooks` Lambda that could be activated if domain separation is desired.

---

### S20.09 — Invoice GSI numbering deviation (P2)

**Sprint:** 20 — Billing & Subscriptions
**Spec says:** `GSI5: PK WS#<workspaceId>, SK INVOICE_DATE#<date>`
**Actual:** Uses `GSI10` with `GSI10PK`/`GSI10SK`

**Resolution:** Update spec to reflect GSI10. The GSI numbering is an internal detail with no functional impact.

---

## Summary

| Category | Count | Items |
|----------|-------|-------|
| External setup / infrastructure | 5 | S19.14, S20.12, S20.11, S18.06, S19.02 |
| Spec-only documentation updates | 8 | S17.01, S17.02, S17.06, S18.03, S18.07, S19.03, S20.02, S20.09 |
| **Total remaining** | **13** | |

All 32 code-level findings from the original 45-item audit have been resolved.
