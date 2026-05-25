# Screen 22: Public Proposal Viewer

**Route:** `/p/[token]` (on app.domain.com)
**Auth required:** No (token-based access)
**Reference in app-structure.md:** Section 3.11
**Type:** Public (customer-facing)

## Purpose

What the recipient (the customer being pitched) sees when they open a proposal link. Customer reads, signs, and accepts (or rejects). This is YOUR customer's customer experience — must look professional.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [Workspace logo]                              [Print/Save]   │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│                    PROPOSAL CONTENT                          │
│                                                              │
│         Cover                                                │
│         Introduction                                         │
│         Scope                                                │
│         Pricing Table                                        │
│         Terms                                                │
│         ...                                                  │
│         ─────────────────────                                │
│         SIGNATURE SECTION                                    │
│         [Accept] [Decline]                                   │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│         Footer: "Powered by [Product]" (subtle)              │
└──────────────────────────────────────────────────────────────┘
```

## Sections

### Section 1: Header

**Components:**
- Workspace logo (left, from sender's workspace settings)
- Workspace name
- Print / Save as PDF buttons (right)
- Minimal — no app navigation (this is customer-facing, not authenticated)

**Behavior:**
- Print uses native browser print (CSS optimized for print media)
- Save as PDF: triggers server-side PDF generation (react-pdf) and download

### Section 2: Proposal Cover

**Components:**
- Large title: proposal title
- "Prepared for: [Customer Name]"
- "Prepared by: [Sender Name], [Sender Email]"
- Date
- Optional cover image (if uploaded)
- Optional workspace tagline

**Behavior:**
- Rendered in clean, professional design (NOT app UI style)
- Custom branding: respects workspace colors (V2)

### Section 3: Proposal Content (All Sections)

**Components:**
- Renders each section from template in order
- Markdown converted to formatted HTML
- Sections:
  - Introduction
  - About Us (workspace info)
  - Scope of Work / Deliverables
  - Timeline
  - Pricing Table (clearly formatted)
  - Terms & Conditions

**Pricing Table Rendering:**
- Professional table style:
  - Description | Quantity | Unit Price | Total
  - Subtotal, Tax, Discount, Final Total
- Bold final total
- Clear currency formatting

**Behavior:**
- Read-only (no editing)
- Smooth scrolling
- Table of contents sidebar (sticky, desktop only) — clickable section links

### Section 4: Signature Section

**Purpose:** Customer accepts or declines the proposal.

**Components:**

*Pre-decision state:*
- Large heading: "Accept this proposal"
- Sub: "By signing below, you accept the terms and proposal as outlined above."
- Two large buttons:
  - **"Accept Proposal"** (primary, prominent green/accent)
  - **"Decline"** (secondary, less prominent)
- Smaller link: "Questions? Reply to the email."

*Accept clicked → opens Sign Modal:*

**Sign Modal Components:**
- Heading: "Sign to accept"
- HTML5 Canvas signature area (~400x150px):
  - "Draw your signature here with mouse or finger"
  - Clear button
  - Smooth signature drawing (smooth lines via interpolation)
- Pre-filled fields:
  - **Full Name** (text input, required, pre-filled from token data if available, editable)
  - **Email** (text input, pre-filled from token, editable but verified at submit)
  - **Title/Role** (optional)
- Date (auto, displayed)
- Checkbox: "☑ I agree this constitutes my legal signature and I accept this proposal as outlined."
- Cancel button + "Sign & Accept" button (primary, only enabled when canvas has signature + checkbox checked)

*Decline clicked → opens Decline Modal:*

**Decline Modal Components:**
- Heading: "Decline this proposal"
- Sub: "We'll let [Sender] know."
- Reason textarea (optional)
- Cancel + "Confirm Decline" buttons

### Section 5: Footer

**Components:**
- Subtle: "Powered by [Product]" with logo
- Privacy policy link
- Workspace contact info (sender email)

**Behavior:**
- Footer minimal to keep focus on proposal content
- "Powered by" can be hidden on white-label plans (V3+)

## Post-Signature Flow

**On successful accept:**

1. **Confirmation screen:**
   - Replace signature section with success state
   - Heading: "Proposal accepted! 🎉"
   - Message: "Thanks, [Customer Name]! [Sender Name] has been notified and will be in touch shortly."
   - Optional: download signed copy button
   - "Back to proposal" link to re-view

2. **Backend actions:**
   - Generate signed PDF (proposal content + signature image + audit info)
   - Store signature PNG to S3
   - Record audit trail in DynamoDB:
     - IP address
     - User agent
     - Timestamp
     - Email
     - Signature image S3 URL
     - All form values
   - Update proposal status to "Accepted"
   - Send notification to sender:
     - Email: "[Customer] accepted '[Proposal Title]'"
     - In-app notification via WebSocket
     - Activity event in deal timeline
   - Send confirmation email to customer with signed PDF attached

**On decline:**

1. **Confirmation screen:**
   - "Thanks for letting us know"
   - Optional: "Reply to [Sender] with feedback" link
   - "Back to proposal" link

2. **Backend actions:**
   - Update proposal status to "Rejected"
   - Send notification to sender with reason (if provided)
   - Activity event in deal timeline

## View Tracking

**Tracking on page load:**

- POST to /api/p/[token]/view-event on page load (silent)
- Records:
  - Timestamp
  - IP address
  - User agent
  - Referrer
- Visible to sender as: "Viewed by [recipient email] at [time]"

**Engagement tracking:**

- Time on page (beacon every 30s while page active)
- Scroll depth (percentage)
- Section visibility (which sections were scrolled into view)
- Clicks on key elements (Accept, Decline, Print, links)
- Sent to backend, surfaced to sender in proposal analytics (V2)

## Token Authentication

**Token structure:**
- Random secure token (32+ chars, URL-safe base64)
- Maps to proposal ID + recipient email in DynamoDB
- Stored hashed for security
- Validated on every request

**Token states:**
- **Active**: valid, displays proposal
- **Expired**: shows "This proposal link has expired" with sender contact
- **Already accepted**: shows accepted state + signed PDF download
- **Already rejected**: shows declined state
- **Revoked**: shows "This link is no longer valid"

**Expiry:**
- Default: 30 days from send (configurable per proposal)
- Sender can extend via app

## Security

- **No authentication required** — anyone with the link can view (intentional for ease of use)
- Token complexity makes guessing infeasible
- HTTPS enforced
- Rate limit by IP: 100 views per hour per IP (anti-scraping)
- Audit trail on every view + sign + decline action
- Signature stored cryptographically (hashed image checksum + S3 URL)
- IP/User Agent logged for legal audit purposes (e-signature legal requirements)

## Legal / E-Signature Compliance

To meet basic e-signature legality (ESIGN Act, eIDAS):
- Clear consent: checkbox before signing
- Intent shown: explicit "Accept Proposal" button
- Audit trail: IP, timestamp, user agent, signature image
- Document integrity: signed PDF stored immutably
- Right to copy: signed PDF emailed to customer
- Customer can decline / withdraw freely

Disclaimer text (small print): "Electronic signatures are legally binding in most jurisdictions. By signing, you agree to be bound by the terms above."

## Responsive / Mobile

- Fully responsive (mobile/tablet/desktop)
- Mobile: optimized for reading + signing
- Signature canvas: full-width, touch-optimized
- Print stylesheet: clean paginated layout
- Tested on iOS Safari + Chrome (most common for customers)

## Loading / Empty / Error States

**Loading:**
- Skeleton placeholders for content
- Logo and frame visible immediately

**Error states:**
- Invalid token: "This proposal link is invalid or has expired."
- Expired: "This proposal expired on [date]. Contact [sender email] for a new link."
- Already signed: "This proposal was accepted on [date]. [Download signed PDF]"
- Network error: "Couldn't load proposal. Please refresh."

**Sign failures:**
- Canvas empty: "Please draw your signature first"
- Form incomplete: highlights missing fields
- Network error during sign: preserves draft, retry button
- After successful sign: "Couldn't load confirmation — your acceptance was recorded"

## API Endpoints

- `GET /api/p/[token]` — fetch proposal data (public, token-auth)
- `POST /api/p/[token]/view-event` — record view event
- `POST /api/p/[token]/engagement` — track engagement (time, scroll, clicks)
- `POST /api/p/[token]/sign` — accept proposal with signature
  - Request: `{ name, email, title, signatureBase64, agreed: true }`
  - Response: `{ success, signedPdfUrl }`
- `POST /api/p/[token]/decline` — decline proposal
  - Request: `{ reason? }`
- `GET /api/p/[token]/signed-pdf` — download signed PDF (post-accept)

## Real-time (Sender Side)

While customer views proposal:
- View events stream to sender via WebSocket
- Sender sees: "alex@acme.com is viewing the proposal now"
- Sender's proposal list updates: status badge changes Sent → Viewed
- Activity feed gets event in real-time

This creates the "Aha!" moment for the sender — they feel the product working.

## Performance

- Static-ish rendering (server-rendered HTML, minimal JS)
- Critical path: render content within 1s on 3G mobile
- Lazy-load signature canvas JS (only when Accept clicked)
- PDF generation: server-side (Lambda + react-pdf), cached for 24h after sign
- Optimize for cold load: this is often first interaction with our brand for the customer

## Branding

- Workspace logo + colors used
- Sender's name and email prominent
- "Powered by [Product]" small but visible (removable on white-label tier V3+)
- Custom domain (V2): senders can use `proposals.theirdomain.com`

## Accessibility

- All content text-readable (no reliance on images for critical info)
- Keyboard navigation through proposal sections + sign flow
- Signature canvas: alternative input methods (V2: typed signature as accessibility option)
- Screen reader announcements for state changes
- High-contrast mode support

## Notes

- This page is the customer's FIRST experience of your product (and your customer's brand) — design quality matters more here than anywhere else
- Don't include any app marketing on this page (keeps focus on the proposal, respects customer relationship)
- "Add comment" feature (V2): customer can leave inline questions before signing
- "Counter offer" feature (V2): customer can propose changes, sender reviews
- "Reminder emails": send reminder to customer if proposal sat unviewed for X days (sender-controlled)
- Signed PDFs stored in S3 with retention policy (7 years for legal compliance)
- Compliance check: ensure terms of use cover e-signature handling
- Test on common email clients: many customers will click from Gmail/Outlook on mobile
