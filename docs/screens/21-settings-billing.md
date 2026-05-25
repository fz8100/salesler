# Screen 21: Settings — Billing

**Route:** `/settings/billing`
**Auth required:** Yes (Owner only for changes)
**Reference in app-structure.md:** Section 3.16
**Type:** App (settings)

## Purpose

Plan management, usage visibility, billing details, invoices. Integrated with Dodo Payments (confirmed supports seat-based add-ons + LTD per Opsler-proven patterns).

## Layout

```
┌────────────────┬──────────────────────────────────────┐
│ Settings Nav   │ BILLING                              │
│ ○ Profile      │                                      │
│ ○ Workspace    │ CURRENT PLAN CARD                    │
│ ○ Team         │                                      │
│ ○ Integrations │ USAGE THIS MONTH                     │
│ ● Billing      │                                      │
│                │ PLAN COMPARISON                      │
│                │                                      │
│                │ PAYMENT METHOD                       │
│                │                                      │
│                │ INVOICES                             │
│                │                                      │
│                │ LIFETIME DEAL (if applicable)        │
│                │                                      │
│                │ CANCEL SUBSCRIPTION                  │
└────────────────┴──────────────────────────────────────┘
```

## Sections

### Section 1: Current Plan Card

**Components:**
- Plan name (large): "Pro Plan"
- Status badge: Active / Past Due / Canceled
- Price: "$99/mo" (or "$82/mo billed annually")
- Billing cycle: Monthly / Annual
- Next renewal date: "Renews on June 15, 2026"
- Seat count (Team tier): "5 base + 2 additional = 7 seats"
- "Manage Subscription" button → opens Dodo customer portal in new tab

**Variants:**

*Free plan:*
- Plan name: "Free"
- No price/renewal
- "Upgrade" CTA prominent

*Past Due:*
- Red warning banner: "Payment failed — update card to continue"
- "Update Payment Method" button

*Canceled (in cancellation period):*
- "Your plan will end on [date]. After that, you'll be on the Free plan."
- "Reactivate" button

*LTD (Lifetime Deal):*
- "Lifetime Deal" badge
- "Plan: Pro (Lifetime)"
- No renewal date
- See LTD section below

**API:**
- `GET /api/billing/subscription` — current plan details

### Section 2: Usage This Month

**Components:**
- Heading: "Usage" + current billing cycle dates
- Multiple usage bars:

**For Free / Solo / Pro:**
- **AI Proposals**: 18 of 25 used (progress bar)
  - Resets on cycle date
  - When at cap: blocks new proposal creation with upgrade prompt
- **Voice memos** (Pro+): 45 of 60 minutes used
- **Email accounts**: 1 of 3 connected
- **Active deals**: 47 of unlimited (info only, no cap)

**For Team:**
- All of the above (unlimited)
- **Seats**: 4 of 5 base used (additional: $29/mo per seat)
- **Team activity**: usage breakdown per member (V2)

**Behavior:**
- Bars: green (< 70%), amber (70-90%), red (> 90% or over)
- Real-time updates as usage occurs
- Tooltip on hover: "Resets on [date]"
- Upgrade prompts near caps

**API:**
- `GET /api/billing/usage` — current cycle usage data

### Section 3: Plan Comparison Table

**Components:**
- Compact comparison table:
  - Columns: Free | Solo | Pro (current?) | Team
  - Rows: key feature differences
  - Current plan highlighted
  - Per-column CTA:
    - Current plan: "Current"
    - Lower plans: "Downgrade" link
    - Higher plans: "Upgrade" button
- Billing toggle (Monthly/Annual) above table

**Behavior:**
- Upgrade button → Dodo checkout / subscription update flow
- Downgrade: shows confirmation modal with effective date (end of current cycle)
- Annual toggle updates prices throughout

**API:**
- `POST /api/billing/checkout` — { plan, billing } → Dodo checkout URL
- `POST /api/billing/change-plan` — for existing subscribers

### Section 4: Payment Method

**Components:**
- Heading: "Payment Method"
- Current card display:
  - Card brand icon (Visa, Mastercard, etc.)
  - Last 4 digits: "•••• 4242"
  - Expiry: "12/27"
  - Billing email
- "Update payment method" button → Dodo portal
- For Free users: "Add payment method" (only required when upgrading)

**Behavior:**
- All card management handled in Dodo customer portal (we don't handle PCI data directly)
- After updates, webhook from Dodo refreshes our cache

**API:**
- `GET /api/billing/payment-method` — cached card info
- `POST /api/billing/portal-session` — generates Dodo portal URL

### Section 5: Billing Address

**Components:**
- Heading: "Billing Address"
- Display current address
- Edit button → form to update
- Used for tax compliance / invoice generation

**Fields:**
- Company name (optional)
- Street address
- City, State/Province, Postal code, Country
- VAT/Tax ID (optional, for EU/international)

**Behavior:**
- Saved with billing record in Dodo
- US-only initially; international support follows

**API:**
- `PATCH /api/billing/address`

### Section 6: Invoices

**Components:**
- Heading: "Invoice History"
- Table:
  - Date
  - Amount
  - Status (Paid / Failed / Refunded)
  - Description (e.g., "Pro Plan — May 2026")
  - Download PDF link
- Pagination if > 12 invoices
- "Download all" link → CSV export of invoice history

**Behavior:**
- PDFs hosted by Dodo, linked here
- Failed invoices show "Update payment" CTA
- Empty state: "No invoices yet"

**API:**
- `GET /api/billing/invoices?cursor=`

### Section 7: Lifetime Deal Info (if applicable)

**Visible only for LTD holders.**

**Components:**
- "Lifetime Deal" badge
- Plan locked at: "Pro (Lifetime)"
- Purchase info:
  - Purchase date
  - Original price paid
  - Reference number
- Features: lists all features included
- "View original deal terms" link

**Behavior:**
- LTDs don't have renewal dates
- Cannot be downgraded (just terminated)
- Cancellation flow: refund window, then account moves to Free

**API:**
- `GET /api/billing/ltd` — LTD-specific data

### Section 8: Cancel Subscription

**Components:**
- Visually separated (Danger Zone style, but less prominent than account deletion)
- "Cancel subscription" button (text link or subtle button)

**Cancel flow:**
1. Modal: "Cancel your [Plan] subscription?"
2. Friction step: "Tell us why?" (optional radio):
   - Too expensive
   - Missing a feature (text field)
   - Not using it
   - Switching to another tool
   - Other (text field)
3. Retention offer (V2): "Stay on Pro at $79/mo for 3 months?"
4. Confirm: "You'll keep [Plan] access until [renewal date]. After that, your account moves to Free."
5. "Confirm cancellation" button

**Behavior:**
- Cancellation takes effect at end of current cycle (not immediate)
- User retains paid features until then
- Send confirmation email
- After end date: webhook from Dodo moves account to Free tier

**API:**
- `POST /api/billing/cancel` — { reason, feedback }

### Section 9: Pause Subscription (V2)

Alternative to cancellation:
- "Pause for 1 / 2 / 3 months"
- Account paused, no charges, data preserved
- Resume manually or auto-resume

## Dodo Payments Integration

**Flow architecture:**

1. **Initial subscription:**
   - User clicks Upgrade → POST /api/billing/checkout → returns Dodo checkout URL
   - User redirected to Dodo checkout page
   - Completes payment
   - Dodo webhook → POST /api/webhooks/dodo → activates subscription
   - User redirected back to /settings/billing with success state

2. **Subscription updates (plan change, payment method):**
   - "Manage Subscription" → POST /api/billing/portal-session → Dodo portal URL
   - User updates in Dodo portal
   - Webhook updates our cache

3. **Seat-based scaling (Team tier):**
   - Add member triggers seat check
   - If over base 5: API call to Dodo adds seat add-on
   - $29/mo prorated to current cycle
   - Confirmation modal in app before adding

4. **Lifetime Deal:**
   - LTD purchases via Dodo (one-time payment, marked in our DB as LTD)
   - No recurring charge
   - Same feature flags as Pro tier

5. **Webhooks to handle:**
   - subscription.created
   - subscription.updated
   - subscription.canceled
   - invoice.paid
   - invoice.failed
   - payment_method.updated

**Security:**
- Webhook signature verification
- Idempotency keys for all billing actions
- Audit log for all subscription changes

## Permissions

- **Owner:** full access to billing
- **Member:** read-only view (sees plan name only, no payment details)

## Empty / Loading / Error States

- Loading: skeleton cards
- Upgrade error: clear message + retry
- Payment failure: prominent banner + "Update payment" CTA
- Webhook delay: optimistic UI with "Confirming..." indicator

## API Endpoints Summary

- `GET /api/billing/subscription`
- `GET /api/billing/usage`
- `POST /api/billing/checkout`
- `POST /api/billing/change-plan`
- `POST /api/billing/cancel`
- `POST /api/billing/portal-session`
- `GET /api/billing/payment-method`
- `PATCH /api/billing/address`
- `GET /api/billing/invoices`
- `GET /api/billing/ltd`
- `POST /api/webhooks/dodo` — webhook receiver

## State Management

- Billing data cached, refreshed on mount + webhook events
- Usage updates real-time via WebSocket
- Modal states for cancel flow, plan change

## Mobile / PWA Adaptations

- All sections stack vertically
- Plan comparison: switch to horizontal scroll or stacked cards
- Dodo portal opens in browser (not embedded)

## Real-time

- Usage bars update live as user creates proposals, etc.
- Plan change webhook → updates UI within seconds
- Failed payment notification → banner appears immediately

## Email Notifications

User receives email for:
- Subscription activation (welcome to [plan])
- Plan changed
- Payment received (receipt)
- Payment failed (urgent action)
- Subscription canceled
- Subscription about to renew (3 days before, optional)

## Notes

- Dodo Payments configuration must support: subscriptions, add-ons (for seats), one-time LTD payments — confirmed earlier in planning
- Stripe India was rejected; Dodo is approved and supports US card processing
- Free → Paid conversion: track funnel from upgrade button → checkout completion
- Annual billing: 17% discount baked in (consistent across tiers)
- Lifetime deals: limited-time offer for early users (e.g., first 25 at $799, next 75 at $999 per Opsler model)
- Tax handling: Dodo handles US sales tax; for international (V2), VAT/GST per region
- "Payment method on file" reminder: prompt to add even on Free if user shows upgrade intent (V2)
- Compliance: clearly show what they're charged + when, link to terms
- Refunds: handled manually via support (V2: self-serve refund within 7 days for non-LTD)
