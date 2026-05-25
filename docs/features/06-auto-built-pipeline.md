# Feature: Auto-Built Pipeline from Email

**Category:** Pipeline / AI
**Tier availability:** All tiers
**Status:** v1
**Build sprint:** Sprint 2
**Related screens:** Screen 07 (Onboarding), 08 (Dashboard), 09 (Pipeline)
**Dependencies:** Gmail Integration, Email Classification, EventBridge, AI (Haiku 4.5)

---

## Overview

The single biggest "wow" moment in the product. Connect Gmail → AI reads your sent emails + replies → identifies sales conversations → creates Deals, Contacts, Companies, Activities automatically. From zero data to populated pipeline in 60 seconds.

## Goals

- **Business:** This is THE differentiator vs Folk/Attio/HubSpot. Auto-built pipeline = primary marketing message
- **User:** Eliminate the dread of setting up a CRM; see your real work reflected immediately
- **Technical:** Reliable, repeatable, idempotent — running multiple times doesn't duplicate

## User Stories

- As a new user, I want my pipeline auto-built from existing emails so I don't have to enter anything
- As a returning user, I want new emails to auto-create deals/contacts so my pipeline stays current
- As a user, I want to correct AI mistakes (mark "not a deal") so the system learns
- As a user, I want to see why a deal was created (which email triggered it)

## Detailed Behavior

### Initial Sync (One-Time, During Onboarding)

```
1. Fetch last 30 days of email (sent + inbox)
2. Group into conversation threads (by Message-ID + References)
3. For each thread:
   a. Classify: is this sales-related? (Haiku)
   b. If yes: extract company, contact, deal stage estimate, value (if mentioned)
   c. Check for existing matching Deal:
      - Same primary contact + topic similarity? → Add to existing
      - Different? → Create new Deal
   d. Create/update Contact + Company records (deduplicated by email/domain)
   e. Create Activity records for each message in thread
4. Push progress updates via WebSocket
5. Complete when all threads processed
```

### Ongoing Sync (Continuous)

```
Every 60s (per active integration):
1. Fetch new emails via IMAP (UID > last_uid) or Gmail API history
2. For each new message:
   a. Identify thread via headers
   b. If thread already linked to a deal: add Activity, push to client
   c. If new thread:
      - Classify (Haiku)
      - If sales: detect/match/create entities (same as initial sync)
3. Update last_uid / historyId in integration record
```

### Entity Matching Rules

**Contact matching:**
- Match by exact email (case-insensitive, normalized)
- No match → create new contact
- Name extracted from "From: Name <email>" header

**Company matching:**
- Match by email domain
- Skip personal domains (gmail.com, yahoo.com, hotmail.com, outlook.com, icloud.com)
- For business domains: create company if not exists
- Company name guessed from domain (e.g., acme.com → "Acme")
- User can rename later

**Deal matching:**
- Within last 90 days, deals with same primary contact + similar topic = candidates
- AI determines topic similarity (subject + body comparison)
- High similarity → add to existing deal as new activity
- Low similarity → new deal

**Stage estimation (AI):**
- Read recent emails in thread
- Determine likely stage: New (just intro'd), Qualified (active discussion), Proposal (numbers/proposals mentioned), Negotiation (terms back-and-forth)
- Default: New

## Acceptance Criteria

### Initial Sync
- [ ] Processes last 30 days of emails by default
- [ ] Both sent and received emails analyzed
- [ ] Threads correctly grouped (no fragmented threads)
- [ ] Classification accuracy: 90%+ on test corpus (manual review of 100 examples)
- [ ] Idempotent: running twice doesn't create duplicates
- [ ] Progress updates pushed via WebSocket at least every 3 seconds
- [ ] Final summary: total emails read, deals created, contacts created
- [ ] Completes within 90s for typical inbox (500 emails)
- [ ] Failures logged with retry mechanism

### Ongoing Sync
- [ ] New emails detected within 90 seconds of receipt
- [ ] Existing threads update without creating duplicate deals
- [ ] New threads create deals only if confidence > 0.7
- [ ] User notified via WebSocket when deal created from email
- [ ] AI cost monitoring: track per-workspace AI spend

### Entity Creation
- [ ] Contacts deduplicated by email (case-insensitive)
- [ ] Companies created only for business domains
- [ ] Company name auto-generated from domain (cleaned up: "acme-corp.com" → "Acme Corp")
- [ ] Contact-Company association created automatically
- [ ] Activities linked to: Deal, Contact, Company

### Provenance / Trust
- [ ] Each deal shows "Created from email: [subject] on [date]"
- [ ] Activity timeline shows the seed email that triggered deal creation
- [ ] User can mark "Not a deal" → archives deal, ignores future emails in thread for classification

### Stage Detection
- [ ] AI suggests initial stage based on email content
- [ ] User can manually change stage at any time
- [ ] Stage changes don't trigger re-classification

### Performance
- [ ] Single-email classification: <2s (Haiku)
- [ ] Batch processing: 10 emails/second sustained
- [ ] No throttling errors at typical user scale

## API Contracts

```
POST /api/onboarding/start-sync
Response: { syncJobId }
(Triggers EventBridge job)

WS /api/ws/sync-progress
Messages:
  { type: 'phase', phase: 'fetching' | 'classifying' | 'creating', ... }
  { type: 'progress', emailsRead, dealsFound, contactsFound, percent }
  { type: 'complete', summary }
  { type: 'error', message, retryable }

POST /api/deals/[id]/mark-not-deal
Request:  { reason? }
Response: { success }
Effect: archive deal, mark thread as 'not sales' for future classifier

GET /api/deals/[id]/provenance
Response: { sourceEmailId, sourceSubject, sourceDate, classifierConfidence }
```

## Data Model

```
Deal
PK: WORKSPACE#[id]
SK: DEAL#[id]
Attributes:
  - id, name (auto-generated: "[Company] — [topic]" or user-edited)
  - companyId, primaryContactId
  - stage, stageChangedAt
  - value (number, null if unknown)
  - currency
  - closeDate (estimated, editable)
  - status: 'open' | 'won' | 'lost'
  - source: 'auto_email' | 'manual' | 'imported'
  - sourceEmailId (the seed email)
  - sourceClassifierConfidence (0-1)
  - createdAt, updatedAt
  - createdBy (userId)
  - ownerId
  - tags: [string]
  - notes (rich text)
  - lastActivityAt
  - aiSuggestedStage (initial suggestion)
GSI: PK=WORKSPACE#[id], SK=DEAL_BY_STAGE#[stage]#[lastActivityAt]
GSI: PK=CONTACT#[id], SK=DEAL#[id] — deals for a contact

Activity
PK: WORKSPACE#[id]
SK: ACTIVITY#[dealId]#[timestamp]#[id]
Attributes:
  - id, dealId, contactId, companyId
  - type: 'email_received' | 'email_sent' | 'note' | 'stage_change' | 'meeting' | 'voice_memo' | ...
  - timestamp
  - source: 'gmail' | 'slack' | 'manual' | 'system' | 'ai'
  - title, body, metadata
  - emailMessageId (if from email)
  - userId (who triggered, null for inbound)
GSI: PK=DEAL#[id], SK=ACTIVITY#[timestamp]

Contact (covered in Feature 13, summary here)
PK: WORKSPACE#[id]
SK: CONTACT#[id]
Attributes:
  - id, type: 'person' | 'company'
  - email (for person), domain (for company)
  - firstName, lastName, displayName
  - companyId (for person)
  - createdFromEmail: bool

ClassifierFeedback (for future ML tuning)
PK: WORKSPACE#[id]
SK: FEEDBACK#[timestamp]#[id]
Attributes:
  - emailMessageId
  - classifierSaid: 'sales' | 'not_sales'
  - userCorrected: 'sales' | 'not_sales'
  - confidence
TTL: 365 days (preserve for model improvement)
```

## AI Prompts

### Email Classification (covered in detail in Feature 17)

### Deal Extraction (Haiku 4.5)

```
System: Extract sales deal info from an email thread. Return JSON only.

User:
Thread subject: {subject}
Messages (chronological):
{messages_truncated}

Existing contacts at this company: {existing_contacts}
Existing deals with primary contact: {existing_deals}

Output JSON:
{
  "isNewDeal": boolean,  // false if this should be added to an existing deal
  "existingDealId": string | null,  // if isNewDeal=false, which one
  "dealName": string,  // suggested name
  "company": { "name": string, "domain": string },
  "primaryContact": { "email": string, "firstName": string, "lastName": string, "title": string | null },
  "stage": "new" | "qualified" | "proposal" | "negotiation",
  "value": number | null,  // if mentioned in emails
  "currency": "USD",
  "summary": string,  // 1 sentence
  "confidence": 0-1
}

Max tokens: 400
Prompt caching: system prompt
```

## Edge Cases

- **Newsletter mistakenly classified as sales:** User clicks "Not a deal" → archives deal, blocks future emails from sender
- **Multi-thread deal (single deal across many email subjects):** AI uses contact + topic similarity, not just subject
- **Reply chain restarted with new subject:** Treat as same deal if same contact + recent enough + topic-similar
- **User has thousands of past sales emails:** Limit initial scan to 30 days; offer "extend backfill" option later
- **AI hallucinates a value not in emails:** Show as suggestion, user must confirm
- **Email from user's own domain (internal):** Skip classification, never create deal
- **Forwarded email from prospect:** Tricky — sender is internal but real prospect is in body. v1: classify based on body keywords; v2: extract original sender
- **Deal already manually created, then email arrives:** Match by contact email → add as activity to existing deal, don't create new
- **User archives auto-created deal:** Don't recreate it; mark `userArchived=true` to ignore future emails in same thread

## Testing Steps

### Test 1: Happy Path Initial Sync
1. Set up test Gmail with 50 known emails (20 sales, 30 not)
2. Trigger initial sync
3. Verify: 20 deals created (or fewer, if some belong to same deal)
4. Verify: contacts deduplicated correctly
5. Verify: stage classification approximately correct (>80% match expected)
6. Verify: each deal has source email reference

### Test 2: Idempotent Re-run
1. Run initial sync once
2. Note number of deals/contacts
3. Run again (force)
4. Verify: NO duplicate deals or contacts created
5. Verify: activities not duplicated

### Test 3: Ongoing Sync Creates New Deal
1. Connected user receives new sales email from new prospect
2. Wait for next polling cycle
3. Verify: deal created within 90s
4. Verify: contact created
5. Verify: activity logged
6. Verify: WebSocket pushes new deal to dashboard

### Test 4: Ongoing Sync Adds to Existing Deal
1. Existing deal with contact alex@acme.com
2. New email arrives from alex@acme.com on related topic
3. Verify: activity added to existing deal, NO new deal created

### Test 5: User Marks "Not a Deal"
1. AI creates incorrect deal from a newsletter
2. User clicks "Not a deal" on the deal card
3. Verify: deal archived
4. Verify: future emails in thread don't recreate deal
5. Verify: classifier feedback recorded

### Test 6: Edge — Personal Domain
1. Receive sales-looking email from someone@gmail.com
2. Verify: contact created
3. Verify: NO company auto-created (personal domain)
4. Deal created with contact but no company

### Test 7: Stage Detection
1. Email thread: "Sending over proposal v3 — please review pricing"
2. Verify: stage estimated as "Proposal" or "Negotiation", not "New"

## Performance Targets

- Initial sync (500 emails): <90s
- Initial sync (2000 emails): <3 min
- Ongoing sync detect new email → deal exists in UI: <90s
- AI classification single email: <2s
- AI deal extraction: <3s

## Out of Scope (v2+)

- Multi-contact deals (one deal, multiple stakeholders) — v1.5
- Importing from Salesforce/HubSpot — v2
- Backfill older than 30 days on-demand — v1.5
- Custom classifier per workspace (fine-tuned to industry) — v2
- Real-time per-user classifier feedback loop — v2
- Email-to-deal customization rules (user-defined) — v2
- Smart suggestion: "Should this email have created a deal?" — v2

## Notes

- **The success of this feature determines product success.** Test extensively with real users' inboxes before launch.
- **Bias toward false-negatives over false-positives:** Better to miss a deal than create 50 garbage deals. Users will manually add missed ones; over-creation damages trust.
- **Initial confidence threshold: 0.7** — tune up if too many false positives, down if missing real deals
- **AI cost: ~$0.50 per onboarding** (500 emails × $0.001 each with Haiku + caching)
- **Reuse Opsler patterns:** EventBridge job orchestration, DynamoDB single-table design
- **Provenance is critical for trust:** Always show users WHY a deal was created. "Created from email subject 'Re: Pricing question'" 
- **Data isolation:** All AI calls scoped by workspace_id; don't leak data between workspaces in batched calls
- **Future ML pipeline (V2):** Use classifier feedback to fine-tune per-workspace; promising path but expensive — defer
