# Feature: Public Proposal Viewer & E-Signature

**Category:** Proposals / Customer-facing
**Tier availability:** View tracking + e-signature: Solo+. Free can share but no tracking or e-sign.
**Status:** v1
**Build sprint:** Sprint 4
**Related screens:** Screen 22 (Public Proposal Viewer)
**Dependencies:** Proposal Editor, react-pdf, AWS SES

---

## Overview

Token-based public URL where prospects view proposals, see them rendered beautifully (no login required), and can sign with HTML5 canvas signature. View tracking captures opens, time-on-page, and section scrolls. Accept/Decline buttons trigger workflows. Signed PDF auto-emailed to both parties with full audit trail (legally compliant per ESIGN Act / eIDAS basic).

## Goals

- **Business:** Close the loop. Proposal → signed contract without leaving the product. Wedge vs PandaDoc.
- **User:** "Send proposal" → "Get signed PDF in inbox" with zero friction for the customer.
- **Differentiation:** Built-in e-sign at this price point is rare. Bundled with proposal generation is unique.

## User Stories

- As a sender, I want a shareable link that prospects can open without an account.
- As a sender, I want to know when the prospect views the proposal.
- As a sender, I want the prospect to sign or decline directly.
- As a sender, I want a signed PDF in my inbox after acceptance.
- As a recipient, I want to view the proposal on mobile easily.
- As a recipient, I want to sign with my finger/mouse — no account required.

## Detailed Behavior

### Token URL

- Format: `https://app.[domain]/p/[opaqueToken]`
- Token: 32-char URL-safe random (nanoid)
- Per-proposal unique
- Optional expiry (default 30 days; configurable)
- Optional password protection (V1.5)
- Revocable (sender can disable link)

### Sending Flow

1. Sender clicks "Send" in editor
2. Modal: recipient email + custom message + expiry options
3. Submit → backend:
   - Generates token URL
   - Sends email via AWS SES with link + custom message
   - Marks proposal `status: 'sent'`
   - Records `sentAt`, `sentTo`
4. Sender returns to editor (now read-only with status indicators)

### Public Viewer Layout

- Header: workspace logo, "Proposal for [Client]"
- Body: rendered proposal (mirrors editor PDF preview, but interactive)
- Sticky footer: "Accept & Sign" / "Decline" / "Have questions?"
- Reading progress bar
- Mobile-optimized (single column, large tap targets)

### View Tracking

- Open event fires on page load (with debounce 5s to avoid bot/preview triggering)
- Scroll depth tracked (25%, 50%, 75%, 100%)
- Time-on-page tracked (heartbeat every 15s, capped 30 min)
- Section visibility tracked (which sections viewed >5s) — V1.5
- Each event sent to backend, stored, surfaces in sender's deal view

### "Have Questions?" Action

- Click → opens email composer (mailto:sender@) OR
- V1.5: in-page chat (form posts back to sender's inbox)

### Accept Flow

1. Click "Accept & Sign"
2. Modal:
   - Display: "Sign your name to accept"
   - Canvas signature pad (HTML5 canvas, ~300x150px)
   - Typed name field (optional, fallback if signature fails)
   - Email field (pre-filled if URL has `?email=`)
   - Date (auto)
   - Legal text: "By signing, I agree to the terms of this proposal."
3. Submit:
   - Validate signature non-empty
   - Capture: signature image (PNG base64), typed name, email, timestamp, IP, user agent
   - Backend creates signed PDF (proposal + signature page + audit trail)
   - Email signed PDF to both sender + recipient
   - Update proposal status: `accepted`, `acceptedAt`, `signature` metadata
4. Confirmation page: "Signed! Both parties will receive the signed PDF."

### Decline Flow

1. Click "Decline"
2. Modal:
   - "Sorry to hear that. Any feedback? (optional)"
   - Textarea
   - Email field (for notification)
3. Submit:
   - Status: `rejected`, `rejectedAt`, `rejectionReason`
   - Notify sender via email + in-app
4. Confirmation: "Thanks for your time."

### Audit Trail

Stored per acceptance:
- All view events (open, scroll, time)
- IP address
- User agent
- Geolocation (best effort, V1.5)
- Signature image
- Typed name (if any)
- Timestamp
- Token used
- Email (entered by signer)

Audit PDF page appended to signed proposal showing this data — required for ESIGN Act compliance.

### Revoke / Expire

- Sender can revoke link from proposal detail
- Revoked: viewer shows "This link is no longer active. Please contact sender."
- Expired: same UX, different message
- Resend: generates new token, old token can stay active or be revoked

### Free Tier

- Can send proposals with shareable link
- NO view tracking
- NO e-signature (recipient just downloads PDF; must sign offline)
- "Get unlimited tracking + e-sign with Solo" upsell at link generation

## Acceptance Criteria

### Send
- [ ] Sender enters recipient email, custom message; submits
- [ ] AWS SES sends email with link
- [ ] Email arrives in <30s
- [ ] Proposal status updates to `sent`
- [ ] Sender's deal timeline records "Proposal sent to [email]"

### Public View
- [ ] Token URL loads without login
- [ ] Proposal renders correctly (matches editor preview)
- [ ] Mobile responsive (<375px width)
- [ ] No console errors
- [ ] Loads in <2s

### View Tracking
- [ ] First open fires after 5s debounce (filters out bot scans)
- [ ] Open event includes IP, UA, timestamp
- [ ] Scroll milestones tracked (25/50/75/100%)
- [ ] Time-on-page accurate within 5%
- [ ] All events appear in sender's deal timeline within 10s
- [ ] Free tier: no tracking events captured

### Accept & Sign
- [ ] Canvas signature works on desktop (mouse) and mobile (touch)
- [ ] Signature persists on canvas (no flicker)
- [ ] "Clear" button on canvas
- [ ] Cannot submit with empty signature
- [ ] Signature image saved as base64 PNG
- [ ] Typed name optional, captured if provided
- [ ] Audit trail captures IP, UA, timestamp
- [ ] Status updates to `accepted` immediately after submit
- [ ] Signed PDF generated within 30s
- [ ] Both parties receive signed PDF email within 60s
- [ ] Confirmation page shown

### Decline
- [ ] Decline modal with reason textarea (optional)
- [ ] Status updates to `rejected`
- [ ] Reason saved
- [ ] Sender notified via email + in-app

### Token Lifecycle
- [ ] Default expiry: 30 days
- [ ] Configurable on send (7/14/30/60/90 days)
- [ ] Expired link shows "Link expired" page
- [ ] Sender can manually revoke
- [ ] Revoked link shows specific message
- [ ] Sender can generate new link

### Security
- [ ] Token is unguessable (32-char nanoid, ~190 bits entropy)
- [ ] No proposal ID exposed in URL or page source
- [ ] HTTPS only
- [ ] No PII in URL (token only)
- [ ] Rate limited (10 views/min per token; protects against abuse)
- [ ] CORS configured for in-page chat (V1.5)

### Legal Compliance (ESIGN Act / eIDAS Basic)
- [ ] Clear intent statement before signing
- [ ] Signer can review document before signing
- [ ] Record of signing (audit trail) preserved
- [ ] Email confirmation to both parties with PDF
- [ ] Signature attributable to person (via email + signature image)
- [ ] Audit trail PDF page in final signed document

### Performance
- [ ] Public viewer page load: <2s
- [ ] Signature submission: <5s (excluding PDF gen)
- [ ] Signed PDF generation: <30s

### UX
- [ ] No browser auth prompts
- [ ] Works in Safari, Chrome, Firefox, Edge, mobile browsers
- [ ] Print-friendly CSS
- [ ] Accessible (WCAG AA): keyboard nav, screen reader labels

## API Contracts

```
POST /api/proposals/[id]/send
Request:  {
  toEmail: string,
  message?: string,
  expiryDays?: number  // default 30
}
Response: { token, sentAt, expiresAt }

POST /api/proposals/[id]/revoke-link
Response: { success }

# Public endpoints (no auth)
GET /api/public/proposals/[token]
Response: {
  proposal,  // safe fields only — no internal IDs
  workspaceBranding: { logo, name },
  status: 'active' | 'expired' | 'revoked' | 'accepted' | 'rejected'
}

POST /api/public/proposals/[token]/view-event
Request:  { type: 'open' | 'scroll' | 'heartbeat', payload }
Response: { success }

POST /api/public/proposals/[token]/accept
Request:  {
  signatureImage: base64,
  typedName?: string,
  email: string
}
Response: { success, signedPdfUrl }

POST /api/public/proposals/[token]/reject
Request:  { reason?: string, email: string }
Response: { success }

GET /api/proposals/[id]/audit-trail
Response: { events: [...] }
```

## Data Model

```
ProposalShare (token)
PK: TOKEN#[token]
SK: TOKEN#[token]
Attributes:
  - proposalId
  - workspaceId
  - createdAt
  - expiresAt
  - createdBy
  - status: 'active' | 'revoked' | 'expired'
  - sentToEmail
  - customMessage
  - viewCount
  - lastViewedAt
GSI1: by proposalId (lookup tokens for proposal)

ProposalViewEvent
PK: PROPOSAL#[proposalId]
SK: VIEW#[timestamp]
Attributes:
  - tokenId
  - eventType: 'open' | 'scroll_25' | 'scroll_50' | 'scroll_75' | 'scroll_100' | 'heartbeat'
  - ip
  - userAgent
  - geolocation (V1.5)
  - durationMs (for heartbeat)
TTL: 365 days

ProposalAcceptance
PK: PROPOSAL#[proposalId]
SK: ACCEPTANCE#[acceptanceId]
Attributes:
  - tokenId
  - signatureImageS3Url
  - typedName
  - signerEmail
  - signedAt
  - ip
  - userAgent
  - geolocation
  - signedPdfS3Url
  - auditTrailJson
  - status: 'accepted' | 'rejected'
  - rejectionReason
```

## AI Prompts

None directly. Audit trail and signed PDF use react-pdf templates with deterministic data.

## Edge Cases

- **Bot/email link scanner triggers open event:** 5s debounce + UA filtering (skip known bots like GoogleBot, Slackbot).
- **Recipient opens link 100 times (spam alert):** Rate limit per IP; sender gets aggregate metric not noise.
- **User signs but PDF gen fails:** Show user "Processing... we'll email you the PDF." Queue retry. Accept status set; PDF emails on success.
- **Recipient on slow connection:** progressive image loading; signature canvas works offline (post-submit fails gracefully with "Try again").
- **Recipient has script blockers:** core view works without JS (server-rendered HTML); signing requires JS.
- **Same token opened on multiple devices:** all view events logged; signature can only be submitted once.
- **Accept then change mind:** rejected after accepted = manual support ticket (V1); v2 might allow reversal.
- **Two signers required (V2):** out of scope for v1.
- **Link forwarded to 3rd party:** events still capture; sender sees IPs (alert if many).
- **Email goes to spam:** SPF/DKIM/DMARC configured properly; SES warming up; "Resend" button.
- **Token guessing:** nanoid 32-char with 64-char alphabet = ~190 bits entropy. Computationally infeasible.

## Testing Steps

### Test 1: Send Proposal
1. Editor with completed proposal
2. Click Send → enter `test@external.com` + message
3. Submit
4. Verify: email sent (check SES logs)
5. Verify: proposal status = sent

### Test 2: Public Viewer Loads
1. Open email, click link (incognito)
2. Verify: viewer page loads in <2s
3. Verify: no login prompt
4. Verify: matches PDF preview from editor
5. Verify: footer shows Accept/Decline

### Test 3: View Tracking
1. Open link (wait 10s)
2. Scroll to 50%
3. Verify in deal timeline (other browser, signed in):
   - "Opened" event with IP
   - "Scrolled 50%" event
   - Time-on-page increasing

### Test 4: Free Tier No Tracking
1. Free workspace sends proposal
2. Recipient opens
3. Verify: NO events in sender's view
4. Verify: upgrade banner visible to sender

### Test 5: Sign on Desktop
1. Click Accept & Sign
2. Draw signature with mouse on canvas
3. Type name (optional)
4. Enter email
5. Submit
6. Verify: confirmation page shown
7. Verify: signed PDF emailed within 60s to sender + recipient
8. Verify: status = accepted

### Test 6: Sign on Mobile
1. Open link on phone
2. Tap Accept & Sign
3. Draw signature with finger
4. Submit
5. Verify: works without scroll/zoom issues

### Test 7: Decline with Reason
1. Click Decline
2. Enter reason "Budget cut, may revisit Q1"
3. Submit
4. Verify: status = rejected
5. Verify: reason captured
6. Verify: sender notified

### Test 8: Expired Link
1. Set expiry 1 day
2. Force-expire (DB update or wait)
3. Open link
4. Verify: "Link expired" page

### Test 9: Revoked Link
1. Sender clicks "Revoke link"
2. Confirm
3. Open link
4. Verify: "This link is no longer active" page

### Test 10: Audit Trail PDF Page
1. Sign a proposal
2. Open generated signed PDF
3. Verify: last page = audit trail (IP, UA, timestamp, signature image)
4. Verify: legally formatted

### Test 11: Bot Filter
1. Simulate request with UA "GoogleBot"
2. Verify: open event NOT recorded
3. Verify: no false-positive notification to sender

### Test 12: Rate Limiting
1. Hit `/api/public/proposals/[token]` 50 times in 1 min
2. Verify: throttled at 10/min
3. Verify: subsequent requests return 429

## Performance Targets

- Public viewer load: <2s
- View event ingestion: <500ms
- Signed PDF generation: <30s
- Email delivery: <60s end-to-end
- Concurrent viewers (per proposal): 100+ supported

## Out of Scope (v2+)

- Two-party signature (both sign) (V2)
- Inline customer comments / counter-offer (V2)
- Section-level scroll heatmap (V1.5)
- Live chat from viewer to sender (V1.5)
- Custom domain for proposals (V3+)
- White-label (remove "Powered by") (V3+)
- Signed PDF stored in cloud and shared via permalink (V2)
- Multi-language viewer (V2)
- Accept with payment (Stripe Connect integration) (V2)
- Notarization / advanced eIDAS (V3+)

## Notes

- **AWS SES configuration:** verified domain, SPF/DKIM/DMARC, dedicated IP recommended at scale.
- **PDF generation:** react-pdf on Lambda. Cold start ~3s; warm <1s. Audit page appended.
- **Signature image storage:** S3, KMS-encrypted at rest. Bucket policy restricts public access.
- **Audit trail = legal defensibility:** keep forever; never delete even after proposal archived.
- **ESIGN Act minimums:** intent, association, attribution, integrity. We meet all four.
- **eIDAS only covers basic e-signatures in v1 (not qualified):** EU customers needing QES should use DocuSign for now.
- **Reuse from Opsler:** any public-facing token-URL patterns; SES wrapper.
- **Don't over-tune anti-bot:** legit recipients sometimes have weird UAs; rather false negative on tracking than false positive blocking.
- **Confirmation email subject lines:** "Signed: [Proposal Title]" — shows up in inboxes legibly.
