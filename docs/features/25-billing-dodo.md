# Feature 25: Billing & Payments (Dodo Payments)

# Important - refer dodopayments implmentation in my other saas - C:\Saas\opsler

## Overview

Subscription billing, payment processing, seat-based add-ons, and lifetime deal (LTD) handling via Dodo Payments. Supports Free, Solo ($49/mo), Pro ($99/mo), Team ($199/mo) tiers with monthly and annual billing cycles. Owner manages billing; members view tier without payment access.

## Goals

- **Primary:** Reliable subscription billing with self-serve upgrade/downgrade/cancel
- **Secondary:** Transparent proration on seat & tier changes (no surprise charges)
- **Tertiary:** Solid webhook handling for subscription state sync

## Why Dodo Payments

- **Merchant of record** (handles VAT/GST/sales tax globally — critical for solo founder in India)
- Native seat-based add-ons via subscription items
- Lower effective rate than Paddle for non-US cards
- LTD support via one-time products with subscription credit conversion
- Approved for Faiz's account (already onboarded)

## User Stories

**As an Owner:**

- I want to upgrade from Free to Solo with my credit card in under 60 seconds
- I want to see exactly what my next charge will be (date, amount, breakdown)
- I want to switch from monthly to annual and get 20% discount
- I want to cancel with one click and keep access until end of period
- I want to download invoices for accounting
- I want to update my payment method without losing my data
- I want my failed payment to retry automatically before access is cut

**As a Member (non-Owner):**

- I want to see what tier my workspace is on (read-only)
- I want to be unable to accidentally cancel my Owner's subscription

## Detailed Behavior

### Pricing Plans

| Tier | Monthly | Annual (save 20%)   | Seats Included | Extra Seats        |
| ---- | ------- | ------------------- | -------------- | ------------------ |
| Free | $0      | $0                  | 1              | N/A                |
| Solo | $49/mo  | $470/yr ($39/mo)    | 1              | N/A                |
| Pro  | $99/mo  | $950/yr ($79/mo)    | 2              | N/A (must upgrade) |
| Team | $199/mo | $1,910/yr ($159/mo) | 5              | $39/mo each        |

### Upgrade Flow (e.g., Solo → Pro)

**1. Owner clicks "Upgrade" on Settings → Billing or any in-app upgrade prompt**

**2. Plan selector modal:**

- Toggle: Monthly / Annual
- Compare current vs new tier features
- "Continue" with selected tier

**3. Dodo Checkout (hosted page or embedded):**

- Card input (Stripe Elements-style)
- Billing address
- VAT ID (optional, B2B)
- Order summary: proration of remaining period at new rate
- "Subscribe" button

**4. On successful payment:**

- Dodo redirects back to `/settings/billing?success=true`
- Webhook fires: `subscription.created` or `subscription.updated`
- Backend updates workspace tier
- UI refreshes via WebSocket: new features unlocked instantly

**5. Confirmation email from Dodo (their template) + our own:**

- Our email: "Welcome to Pro! Here's what's new..."

### Downgrade Flow

**1. Owner clicks "Downgrade" on Settings → Billing**

**2. Confirmation modal:**

- "Switch to Solo? You'll lose access to: [feature list]. Change takes effect on next billing date (Dec 15)."
- "Downgrade Now (Lose features immediately)" or "Downgrade at Period End"

**3. Schedule downgrade:**

- Dodo schedules subscription change at period end
- UI shows banner: "Downgrading to Solo on Dec 15. [Undo]"

**4. At period end:**

- Webhook: `subscription.updated`
- Tier downgraded
- Features locked
- If seats > new tier limit: block downgrade earlier (Settings shows error)

### Cancel Flow

**1. Owner clicks "Cancel Subscription"**

**2. Retention modal (1 attempt):**

- "Before you go: what's the reason?"
- Options: Too expensive / Missing feature / Switching tools / Not using / Other
- Optional feedback text
- "Keep Subscription" or "Cancel Anyway"

**3. On confirm:**

- Subscription scheduled to cancel at period end
- Banner: "Subscription ends Dec 15. [Reactivate]"
- Access continues until period end

**4. After period end:**

- Workspace downgrades to Free tier
- Read-only data access (deals, proposals, contacts visible but no new actions)
- Reactivate anytime

### Reactivate

**1. Owner clicks "Reactivate" on banner or Settings**

**2. If period still active:** subscription resumes, banner disappears, no charge

**3. If past period end:** new subscription flow (card may have changed)

### Seat Add-On (Team Tier)

**Adding 6th seat to Team:**

- See feature 24 for invite flow
- On accept: Dodo subscription has new `seat_addon` quantity
- Webhook updates workspace `seatsUsed`
- Prorated charge calculated automatically by Dodo

**Removing seat (member removed):**

- Webhook fires: subscription quantity decremented
- Credit applied to next invoice

### Payment Method Update

**1. Settings → Billing → "Update Payment Method"**

**2. Redirect to Dodo customer portal (hosted)**

- Update card, address, VAT
- Saved automatically

**3. Failed payment recovery:**

- Dodo retries: 3 attempts over 7 days (built-in dunning)
- Each failure: email user + in-app banner
- After 3 failed attempts: subscription paused
- Workspace downgrades to Free until payment succeeds
- Data preserved (read-only access)

### Invoices

**Settings → Billing → "Invoices" tab:**

- List of all invoices with: date, amount, status (paid/pending/failed), [Download PDF]
- PDFs hosted by Dodo (compliant invoice with VAT details)
- Tax breakdown visible (important for international users)

### Lifetime Deal (LTD)

**v1.5 feature, not v1.** Designing now to avoid rework.

**LTD product:**

- Dodo one-time product: "Lifetime Pro Plan - $499"
- Limited inventory (e.g., 100 codes)
- Code generated on purchase
- Code applied: workspace permanently Pro tier (no recurring billing)
- Includes 1 year of AI credits + 50/mo refill thereafter

**LTD restrictions:**

- Non-transferable
- One workspace per code
- Future tier upgrades (e.g., to Team) charged at delta + ongoing

### Billing Email Notifications

All sent via SES, from `billing@product.com`:

- **Welcome:** On subscription start
- **Receipt:** On successful payment
- **Failed payment:** On each retry attempt
- **Payment recovered:** On successful retry
- **Cancellation confirmation:** On cancel scheduled
- **Subscription ended:** On period end after cancel
- **Tier changed:** On upgrade/downgrade
- **Annual renewal reminder:** 14 days before annual renewal

## Acceptance Criteria

### Subscription Flows

- [ ] Upgrade Free → Solo: card → payment → tier upgraded within 30 seconds
- [ ] Upgrade with proration: shows accurate breakdown of charge
- [ ] Downgrade: scheduled at period end (not immediate by default)
- [ ] Cancel: scheduled at period end, banner shows date
- [ ] Reactivate: works before AND after period end
- [ ] Annual billing: 20% discount applied correctly
- [ ] Switching monthly → annual mid-cycle: prorated correctly

### Seat Management

- [ ] Adding seat on Team tier: $39/mo prorated charge
- [ ] Removing seat: prorated credit applied
- [ ] Seat changes sync with workspace seat count within 30 seconds
- [ ] Pro tier rejects 3rd seat (forces Team upgrade)

### Payment Handling

- [ ] Failed payment triggers retry (Dodo's built-in 3x over 7 days)
- [ ] User notified via email on each retry
- [ ] After exhausting retries: workspace downgrades to Free
- [ ] Reactivating with updated card restores tier
- [ ] Payment method update via Dodo portal works

### Invoices & Tax

- [ ] Each successful charge generates invoice
- [ ] Invoices downloadable as PDF
- [ ] Tax/VAT visible on invoice
- [ ] VAT ID can be added to invoice (B2B)

### Webhooks

- [ ] All Dodo webhook events processed within 5 seconds
- [ ] Webhook signature verified (HMAC)
- [ ] Idempotency: same event_id processed multiple times → single effect
- [ ] Failed webhook → retry queue + alert engineering

### Access Control

- [ ] Only Owner can access billing pages
- [ ] Members see read-only tier badge
- [ ] After downgrade to Free: features locked but data preserved
- [ ] Free tier with too many deals: shows soft limit warning (not blocked)

### Edge Cases

- [ ] Subscription created but webhook lost: reconciliation job catches
- [ ] User cancels then upgrades during grace period: existing subscription resumes
- [ ] Multiple workspaces under one user: each billed separately
- [ ] Workspace deletion cancels Dodo subscription

## API Contracts

### GET /api/billing/subscription

Current subscription state

```json
Response 200:
{
  "tier": "pro",
  "status": "active" | "trialing" | "past_due" | "canceled" | "incomplete",
  "billingCycle": "monthly" | "annual",
  "currentPeriodStart": "2026-05-01T00:00:00Z",
  "currentPeriodEnd": "2026-06-01T00:00:00Z",
  "cancelAtPeriodEnd": false,
  "seats": {
    "included": 2,
    "used": 2,
    "addOns": 0,
    "addOnPricePerSeat": 3900
  },
  "amount": 9900, // cents
  "currency": "USD",
  "nextChargeAt": "2026-06-01T00:00:00Z",
  "nextChargeAmount": 9900,
  "paymentMethod": {
    "brand": "visa",
    "last4": "4242",
    "expiryMonth": 12,
    "expiryYear": 2027
  }
}
```

### POST /api/billing/checkout

Create Dodo Checkout session

```json
Request:
{
  "tier": "pro" | "team",
  "billingCycle": "monthly" | "annual",
  "successUrl": "https://app.product.com/settings/billing?success=true",
  "cancelUrl": "https://app.product.com/settings/billing"
}

Response 200:
{
  "checkoutUrl": "https://checkout.dodo.com/cs_abc123",
  "sessionId": "cs_abc123"
}
```

### POST /api/billing/portal

Create Dodo customer portal session

```json
Response 200:
{
  "portalUrl": "https://billing.dodo.com/portal/abc123"
}
```

### POST /api/billing/cancel

Cancel subscription at period end

```json
Request:
{
  "reason": "too_expensive" | "missing_feature" | "switching" | "not_using" | "other",
  "feedback": "string, optional"
}

Response 200:
{
  "cancelAtPeriodEnd": true,
  "periodEnd": "2026-06-01T00:00:00Z"
}
```

### POST /api/billing/reactivate

Reactivate canceled subscription

```json
Response 200:
{
  "tier": "pro",
  "status": "active",
  "cancelAtPeriodEnd": false
}
```

### POST /api/billing/change-cycle

Switch monthly ↔ annual

```json
Request:
{
  "billingCycle": "annual"
}

Response 200:
{
  "billingCycle": "annual",
  "prorationAmount": -1500, // negative = credit
  "nextChargeAt": "2026-06-01T00:00:00Z"
}
```

### GET /api/billing/invoices

List invoices

```json
Response 200:
{
  "invoices": [
    {
      "id": "in_abc123",
      "amount": 9900,
      "currency": "USD",
      "status": "paid",
      "date": "2026-05-01T00:00:00Z",
      "pdfUrl": "https://...",
      "periodStart": "2026-05-01T00:00:00Z",
      "periodEnd": "2026-06-01T00:00:00Z"
    }
  ]
}
```

### POST /api/webhooks/dodo

Receive Dodo webhook events (server-to-server)

```json
Request (Dodo sends):
{
  "event_id": "evt_abc",
  "event_type": "subscription.created" | "subscription.updated" | "subscription.deleted" | "invoice.paid" | "invoice.payment_failed" | ...,
  "data": { ... },
  "created_at": "2026-05-24T12:00:00Z"
}

Headers:
- Dodo-Signature: <HMAC>

Response 200: { "received": true }
Response 400: { "error": "invalid_signature" }
```

## Data Model (DynamoDB Single-Table)

**Subscription:**

- PK: `WS#<workspaceId>`
- SK: `SUBSCRIPTION`
- Attributes: `dodoSubscriptionId`, `dodoCustomerId`, `tier`, `status`, `billingCycle`, `currentPeriodStart`, `currentPeriodEnd`, `cancelAtPeriodEnd`, `seatsIncluded`, `seatsAddOn`, `amount`, `currency`, `createdAt`, `updatedAt`
- GSI3: PK `DODO_CUSTOMER#<dodoCustomerId>`, SK `WS#<workspaceId>` (for webhook lookup)
- GSI4: PK `DODO_SUBSCRIPTION#<dodoSubscriptionId>`, SK `WS#<workspaceId>` (for webhook lookup)

**Webhook Event (idempotency):**

- PK: `WEBHOOK_EVENT#<eventId>`
- SK: `METADATA`
- Attributes: `eventType`, `processed`, `processedAt`, `payload` (compressed)
- TTL: 30 days

**Invoice:**

- PK: `WS#<workspaceId>`
- SK: `INVOICE#<invoiceId>`
- Attributes: `dodoInvoiceId`, `amount`, `currency`, `status`, `date`, `pdfUrl`, `periodStart`, `periodEnd`
- GSI5: PK `WS#<workspaceId>`, SK `INVOICE_DATE#<date>` (for chronological listing)

## Webhook Handling

### Event Types to Handle

| Event                         | Action                            |
| ----------------------------- | --------------------------------- |
| `subscription.created`        | Set workspace tier, seatsIncluded |
| `subscription.updated`        | Update tier, seats, status        |
| `subscription.deleted`        | Downgrade to Free                 |
| `invoice.paid`                | Save invoice record, send receipt |
| `invoice.payment_failed`      | Email user, notify in-app         |
| `subscription.trial_will_end` | Send trial-ending email           |
| `customer.updated`            | Sync payment method info          |

### Webhook Security

- **HMAC signature verification** on every request
- Reject if signature invalid (return 400)
- Use raw request body for signature (not parsed JSON)
- Store webhook secret in AWS Secrets Manager

### Idempotency

- Every event has `event_id` from Dodo
- Check DynamoDB: PK `WEBHOOK_EVENT#<eventId>`
- If exists with `processed: true`: return 200 immediately (no-op)
- If exists with `processed: false`: retry processing
- If not exists: create record, process, mark processed

### Reconciliation Job

- Daily Lambda runs at 2 AM UTC
- Queries Dodo API for all subscriptions
- Compares with DynamoDB state
- Fixes drift (e.g., webhook lost)
- Alerts engineering on discrepancies

## Edge Cases

**1. Webhook arrives before user redirect:** Common race condition.

- Webhook updates DB → user redirects to /settings/billing?success=true
- UI fetches fresh state → sees updated tier
- If user lands before webhook: poll for 10 seconds, show "Activating..."

**2. User has multiple workspaces:** Each workspace has its own subscription.

- Dodo customer can have multiple subscriptions
- Map customer.id → list of workspace.ids in DynamoDB

**3. Card declined during upgrade:**

- Dodo returns error → user stays on checkout page
- Tier unchanged
- User retries with new card

**4. Refund requested (within 30 days):**

- Owner emails support: support@product.com
- Manual review (v1)
- v2: self-serve refund via Owner UI

**5. Tax exempt customer (e.g., charity):**

- Add VAT exempt status to Dodo customer
- Tax not charged
- Manual via Owner contacting support

**6. Currency mismatch:**

- Dodo charges in USD by default
- Local currency display only (FX from Dodo)
- Future v2: native currency billing

**7. Annual renewal failed:**

- User keeps Pro access until grace period ends (7 days)
- Daily reminder emails
- After 7 days: downgrade to Free
- 30-day grace before data deletion

**8. LTD code applied to existing paid subscription:**

- Existing subscription canceled (no refund of remaining time)
- LTD activated (lifetime Pro)
- User notified of cancellation + LTD activation

## Testing Steps

### Happy Path: Upgrade Free → Solo

1. Sign in to Free workspace
2. Settings → Billing → "Upgrade to Solo"
3. Plan selector: Solo Monthly $49 → Continue
4. Dodo Checkout → enter test card `4242 4242 4242 4242`
5. Submit → redirected to billing page with success banner
6. ✅ Tier shows "Solo," next charge date shows
7. Webhook log shows `subscription.created` processed
8. AI features unlocked instantly

### Happy Path: Cancel & Reactivate

1. Sign in as Solo user
2. Settings → Billing → "Cancel Subscription"
3. Reason: "Too expensive" → "Cancel Anyway"
4. ✅ Banner: "Subscription ends [date]"
5. Click "Reactivate" → banner gone, no charge
6. Settings shows active subscription

### Edge: Failed Payment

1. Set up subscription with card `4000 0000 0000 0341` (Dodo test card: fails on subsequent charges)
2. Wait for renewal date
3. ✅ Email arrives: "Payment failed, retrying"
4. Update card to `4242...` in Dodo portal
5. Next retry succeeds
6. ✅ Subscription remains active, recovered

### Edge: Webhook Idempotency

1. Manually replay same webhook event 3 times (via curl)
2. ✅ Only 1 DB write, no duplicate side effects

### Edge: Downgrade with Excess Seats

1. Team tier, 4 active members
2. Try downgrade to Pro (2-seat limit)
3. ✅ Error: "Remove 2 members before downgrading"

## Performance Targets

- **Webhook processing:** <2 seconds end-to-end
- **Checkout session creation:** <500ms
- **Subscription state fetch:** <100ms (DynamoDB read)
- **UI tier change reflection:** <5 seconds after webhook
- **Reconciliation job duration:** <2 minutes for 1000 workspaces

## Out of Scope (v2+)

- Self-serve refunds in UI — v2
- Annual-only discount codes / promo codes — v1.5
- Affiliate / referral program — v2
- Team / Enterprise custom pricing (manual quote) — v2
- Bulk invoicing for agencies (single invoice for multiple workspaces) — v3+
- Usage-based billing for AI overages — v2
- Crypto payment support — v3+
- Multiple payment methods per customer (primary + backup) — v2
- Auto-collection of dunning failures via SMS — v2

## Notes

- **Dodo handles tax/VAT globally** as merchant of record — major reason for choice
- **Webhook signature secret:** rotate quarterly via AWS Secrets Manager
- **Use Dodo test mode** for all development; switch to live mode for production
- **Save Dodo customer_id on first subscription:** reuse for future subscriptions
- **Monitor webhook success rate:** alert if <99% over 1 hour
- **Annual billing default discount: 20%** — competitors do 15-25%, ours is mid-range
- **LTD price point:** $499 lifetime Pro, with anti-abuse: 100 codes max, 1 workspace per code
- **Reuse Opsler:** Dodo Payments integration code (auth, webhook handler, subscription state machine)
- **Compliance:** Dodo handles PCI DSS for us (we never see card numbers)
