# Feature: Email Classification (AI)

**Category:** AI / Pipeline Foundation
**Tier availability:** All tiers
**Status:** v1
**Build sprint:** Sprint 2
**Related screens:** Used by Onboarding, Inbox, Pipeline auto-build
**Dependencies:** Gmail Integration, Anthropic API

---

## Overview

Every incoming email is classified by Haiku 4.5 as sales-related or not. Sales emails feed the pipeline auto-build; non-sales emails are filtered out of the app (still in user's Gmail). This is the foundation that makes auto-built pipeline trustworthy.

## Goals

- **Business:** Trustworthy pipeline = high feature adoption; bad classification = user abandons
- **Technical:** Sub-2-second classification per email at scale; <$0.001 per classification with prompt caching
- **Accuracy:** Target 92%+ precision (sales emails correctly identified as sales), 95%+ recall (don't miss real sales)

## User Stories

- As a user, I want only sales emails to appear in my inbox (not newsletters, receipts)
- As a user, I want misclassifications to be correctable (and the system to learn)
- As a user, I want to know why an email was classified as sales (or not)

## Detailed Behavior

### Classification Pipeline

```
1. Email arrives via IMAP/OAuth sync
2. Skip if from user's own domain (internal email)
3. Skip if matches known patterns (no-reply@, do-not-reply@, marketing@)
4. Truncate body to 2000 chars (cost optimization)
5. Send to Haiku 4.5 with cached system prompt
6. Parse response: { isSales, confidence, category, reasoning }
7. Store classification result (for later correction/learning)
8. If isSales=true AND confidence > 0.5:
   - Proceed to deal extraction pipeline (Feature 06)
   - Email appears in app inbox
9. If isSales=false OR confidence < 0.5:
   - Don't create deal/activity
   - Email NOT shown in app inbox (still in Gmail)
```

### Categories
- `lead` — prospect inquiry
- `negotiation` — pricing/terms discussion
- `scheduling` — meeting coordination
- `proposal` — sending/discussing proposals
- `customer_question` — pre-purchase inquiry
- `not_sales` — newsletter, receipt, internal, support, personal

### User Override
- "All Email" toggle in inbox shows non-sales emails (filtered by default)
- User can mark misclassified emails: "This IS sales" / "This is NOT sales"
- Feedback stored for future ML pipeline (V2)
- Marking "not sales" archives any auto-created deal from this thread

## Acceptance Criteria

### Classification Quality
- [ ] Precision >92% on test corpus (200 manually labeled emails)
- [ ] Recall >95% on test corpus
- [ ] Classification latency: <2s per email
- [ ] Cost per classification: <$0.001 (with prompt caching)
- [ ] No PII or full email body persisted in classifier feedback DB

### Pipeline Integration
- [ ] Classification runs before deal extraction
- [ ] Only sales-classified emails proceed to deal pipeline
- [ ] Confidence threshold 0.5 for inbox visibility, 0.7 for deal creation
- [ ] Skipped patterns (no-reply, internal) don't consume AI budget

### User Feedback
- [ ] "All Email" toggle reveals filtered emails
- [ ] Per-email "Mark as not sales" / "Mark as sales" action
- [ ] User feedback recorded in `ClassifierFeedback` table
- [ ] Marking "not sales" removes from inbox, archives deal if any
- [ ] Future emails from same sender: classifier weighted by past feedback (V1.5 enhancement)

### Cost Management
- [ ] Prompt caching used for system prompt (90% cost reduction)
- [ ] Workspace-level cost tracking
- [ ] Soft cap: $X/day per workspace; over → throttle (alert ops)

### Edge Cases
- [ ] Empty body / headers-only email: classify as not_sales without AI call
- [ ] Foreign language email: translate context in prompt (Haiku is multilingual)
- [ ] HTML-heavy marketing email: text extraction before classification
- [ ] Encrypted email: skip body, classify based on sender domain reputation

## API Contracts

Internal API (not user-facing):

```
POST /internal/classify-email
Request:  {
  workspaceId,
  emailMessageId,
  from: { email, name },
  to: [emails],
  subject,
  bodyText (truncated to 2000 chars),
  threadHistory: [prior 3 messages summary] (optional)
}
Response: {
  isSales: boolean,
  confidence: 0-1,
  category: 'lead' | 'negotiation' | 'scheduling' | 'proposal' | 'customer_question' | 'not_sales',
  reasoning: string  // brief explanation
}
```

User-facing:

```
POST /api/emails/[messageId]/feedback
Request:  { correctedClass: 'sales' | 'not_sales' }
Response: { success, classifierUpdated: bool }
```

## Data Model

```
EmailClassification
PK: WORKSPACE#[id]
SK: CLASSIFICATION#[emailMessageId]
Attributes:
  - emailMessageId
  - classified: 'sales' | 'not_sales'
  - confidence
  - category
  - classifiedAt
  - model: 'haiku-4.5'
  - cost: number (cents)
TTL: 90 days (analytical purposes only)

ClassifierFeedback
PK: WORKSPACE#[id]
SK: FEEDBACK#[timestamp]
Attributes:
  - emailMessageId
  - originalClassification
  - userCorrection
  - userId (who provided feedback)
  - createdAt
TTL: 365 days (for V2 ML pipeline)
```

## AI Prompt

```
System: You classify business emails as sales-related or not for a sales CRM.

Sales emails are those involving:
- Prospect inquiries about products/services
- Active deal negotiations (pricing, terms, scope)
- Sales meeting scheduling with prospects
- Proposal discussions
- Customer questions during purchase consideration
- Cold outreach you sent or are receiving

NOT sales:
- Newsletters, marketing announcements
- Internal team emails (same domain as user)
- Receipts, billing notifications
- Personal correspondence
- Support requests from existing customers (post-purchase)
- Job applications
- Automated notifications (CI, monitoring, etc.)

Output JSON only, no other text:
{
  "isSales": boolean,
  "confidence": 0.0-1.0,
  "category": "lead" | "negotiation" | "scheduling" | "proposal" | "customer_question" | "not_sales",
  "reasoning": "brief 1-sentence explanation"
}

User:
From: {sender_email} ({sender_name})
To: {recipient_emails}
Subject: {subject}
Date: {date}
Body:
{body_truncated_2000_chars}

User domain (for internal detection): {user_email_domain}
Recent thread context (if any): {thread_summary}

Model: Haiku 4.5
Max output tokens: 200
Temperature: 0
Prompt caching: yes (system prompt)
```

## Edge Cases

- **Newsletter from a CRM company:** Likely marked not_sales but may be ambiguous; user feedback corrects
- **Internal email about a deal:** From own domain, may be relevant; v1 skips, v2 adds nuance
- **Email arrives during onboarding sync:** Classified inline as part of sync, not queued separately
- **Reply to your sent email from same prospect:** Treat as continuation, inherit prior classification
- **Very long email (>10K chars):** Truncate to 2000 chars; first 2K usually sufficient
- **Email in unsupported language:** Haiku handles common languages well; rare languages may misclassify
- **Adversarial: prospect tries to fool classifier:** Low risk; tier of trust correct

## Testing Steps

### Test 1: Accuracy Benchmark
1. Prepare test corpus of 200 emails (100 sales, 100 not, manually labeled)
2. Run classifier on all
3. Verify: precision >92%, recall >95%
4. Document false positives + negatives for prompt iteration

### Test 2: Latency
1. Classify 50 emails sequentially
2. Verify: avg <2s per email
3. Verify: 99th percentile <5s

### Test 3: Cost
1. Run 1000 classifications
2. Compute total Anthropic API cost
3. Verify: <$1.00 total (with caching)

### Test 4: User Feedback Loop
1. Email classified as not_sales (but actually IS sales)
2. User clicks "Mark as sales"
3. Verify: feedback recorded
4. Verify: deal extraction pipeline kicks in retroactively
5. Verify: deal/contact created

### Test 5: Skip Patterns
1. Send emails from: no-reply@x.com, notifications@y.com
2. Verify: skipped without AI call (no cost incurred)
3. Verify: not_sales classification recorded

### Test 6: Internal Email Skip
1. Email from teammate@user-domain.com
2. Verify: skipped (or classified locally without AI)

## Performance Targets

- Classification: <2s per email
- 99th percentile: <5s
- Cost per email: <$0.001 (with caching)
- Daily throughput: 10K classifications/min sustained

## Out of Scope (v2+)

- Per-workspace fine-tuned classifier (using collected feedback) — v2
- Multi-language explicit support — v2 (Haiku handles passably in v1)
- Confidence-based UI (show "low confidence" badge to user) — v1.5
- Re-classify on user feedback retroactively (last 30d) — v1.5
- A/B test different prompts — v1.5
- Classifier explainability (highlight phrases that triggered classification) — v2

## Notes

- **Prompt caching is essential:** without it, costs 10x higher. Use Anthropic's prompt cache control headers.
- **Skip patterns matter:** ~30% of inbox is automated mail; skipping saves 30% of cost
- **Confidence threshold tuning:** start 0.5 for inbox display, 0.7 for deal creation. Adjust based on user feedback.
- **The 92% precision target is conservative:** great prompt + good test corpus → 95%+ achievable
- **Reuse from Opsler:** any existing AI call wrapper with retry/timeout
- **Watch token usage:** body truncation at 2000 chars saves cost without losing accuracy
