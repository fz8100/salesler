# Feature: Needs Attention Ranking

**Category:** AI / Dashboard
**Tier availability:** All tiers (with Pro+ getting AI reasoning)
**Status:** v1
**Build sprint:** Sprint 3
**Related screens:** Screen 08 (Dashboard)
**Dependencies:** Auto-Built Pipeline, Activity tracking, AI (Haiku for reasoning)

---

## Overview

Algorithmic ranking of which deals need attention right now. Displayed as cards on the dashboard. Sorted by urgency score. Provides quick triage without overwhelming the user. Powered by rules + AI reasoning.

## Goals

- **User:** "Where do I focus?" answered in <5 seconds at the start of every session
- **Business:** Drives daily active usage (core daily ritual)
- **Differentiation:** No CRM ranks deals by urgency this intelligently

## User Stories

- As a user, I want to know which 3-5 deals need action right now
- As a user, I want to understand WHY a deal needs attention
- As a user, I want to take action directly from the card (reply, snooze, mark done)

## Detailed Behavior

### Scoring Algorithm

Each open deal gets an urgency score (0-100) based on:

| Signal | Weight | Description |
|---|---|---|
| Days since last activity | +10/day after 3 days | Stale deals climb the list |
| Unanswered message from prospect | +30 | Top signal — they're waiting |
| Proposal viewed but not signed | +25 | Active interest, decision pending |
| Proposal sent but not viewed (>3d) | +20 | They're ignoring or missed it |
| Meeting today/tomorrow | +35 | Time-sensitive prep |
| Stage stagnation (>14d same stage) | +15 | Deal stuck |
| Recent value increase | +10 | Higher stakes |
| Snoozed-until-now ending today | +20 | User scheduled reminder |
| Closed Lost recovered (signal) | -50 | De-prioritize won/lost |

Score capped at 100. Top 5 shown by default.

### Card Display

Each card shows:
- Deal name + company
- Stage badge + value
- **Reason badge:** "5 days since last reply" / "Viewed proposal twice" / "Meeting at 2 PM"
- Quick actions:
  - **Open** → deal detail
  - **Draft Reply** (if email-actionable; opens AI draft)
  - **Snooze** (1d/3d/1w)
  - **Mark Done** (acknowledged, removed from list for today)

### Reasoning Generation (Pro+)
- For each top-ranked deal, AI generates one-sentence reason
- Free/Solo: rule-based reason ("5 days since last reply")
- Pro/Team: AI-generated ("They went silent after viewing your pricing twice — likely budget pushback")

### Mark Done Behavior
- "Mark Done" doesn't change deal state; just removes from today's list
- Returns to ranking tomorrow if score still high

### Refresh
- Auto-refresh every 30 min
- Manual refresh button
- Live updates via WebSocket when new email arrives that affects ranking

## Acceptance Criteria

### Algorithm
- [ ] Score calculated for every open deal on dashboard load
- [ ] Top 5 deals shown by default (configurable: 3, 5, 10)
- [ ] Closed Won/Lost deals excluded from ranking
- [ ] Snoozed deals excluded until snooze expires
- [ ] Score recalculated when activity changes (event-driven)

### Reasoning
- [ ] Free/Solo: rule-based reasons (no AI call)
- [ ] Pro/Team: AI-generated reasons (Haiku, 1 sentence each)
- [ ] AI reasoning cached 4 hours per deal (cost optimization)
- [ ] AI reasoning regenerates if significant new activity

### Card Actions
- [ ] Open → /deals/[id]
- [ ] Draft Reply → opens AI follow-up modal (Feature 17)
- [ ] Snooze opens picker (1d/3d/1w/custom)
- [ ] Mark Done removes card for today; doesn't change deal

### Auto-refresh
- [ ] Every 30 min, recalculate scores
- [ ] WebSocket events that affect score trigger immediate refresh
- [ ] User-initiated refresh button (rate-limited 1/min)

### Tier Differentiation
- [ ] All tiers see the ranking
- [ ] Free/Solo: rule-based reasons only
- [ ] Pro/Team: AI-enhanced reasons + smarter weighting

### Empty State
- [ ] No deals needing attention: friendly message "All deals quiet — good time to prospect!"
- [ ] No deals at all: directs to inbox to start conversations

### Performance
- [ ] Score calc for 100 deals: <500ms (rule-based)
- [ ] AI reason generation: <2s per deal (parallelizable)
- [ ] Dashboard render with cards: <1s total

## API Contracts

```
GET /api/dashboard/needs-attention?limit=5
Response: {
  cards: [{
    dealId, dealName, company, stage, value,
    score, reason, reasonSource: 'rule' | 'ai',
    quickActions: ['open', 'draft_reply', 'snooze', 'mark_done']
  }],
  generatedAt
}

POST /api/dashboard/needs-attention/[dealId]/mark-done
Response: { success }
# Marks dismissed for today (resets at midnight user TZ)

POST /api/dashboard/needs-attention/[dealId]/snooze
Request:  { until: ISO timestamp }
Response: { success }
```

## Data Model

```
DealUrgencyScore (computed/cached)
PK: WORKSPACE#[id]
SK: URGENCY#[dealId]
Attributes:
  - dealId
  - score (0-100)
  - reasonRule (string, rule-based)
  - reasonAi (string, AI-generated, nullable)
  - reasonGeneratedAt
  - aiCachedUntil
  - lastCalculatedAt
TTL: 7 days

DealDismissed
PK: USER#[userId]
SK: DISMISSED#[date]#[dealId]
Attributes:
  - dealId
  - dismissedAt
TTL: end of user's day (auto-clears)
```

## AI Prompt (Pro+ Reasoning)

```
System: Explain in 1 sentence why this sales deal needs attention NOW.
Tone: Direct, specific, actionable. No fluff. Don't repeat the user's data—interpret it.

Examples:
- "Viewed pricing twice yesterday but went silent — likely deciding on budget."
- "5 days post-proposal with no reply; send a soft check-in."
- "Meeting in 2 hours; review last call's notes."

User context:
Deal: {deal_name} ({company})
Stage: {stage}
Last activity: {summary_of_last_3_events}
Signal: {primary_urgency_signal}
Engagement: {proposal_views, recent_replies, etc.}

Output: 1 sentence (max 25 words).

Model: Haiku 4.5
Max tokens: 50
Temperature: 0.3
Prompt caching: system prompt
```

## Edge Cases

- **All deals snoozed:** empty state with snooze info
- **Brand new workspace (no deals):** "Connect Gmail to see deals here" CTA
- **Deal scored high then user replies:** score drops on next recalc; card may drop off
- **Same deal stays in top-5 for days:** acceptable; that's the point. User can snooze if not actionable.
- **Score tie:** secondary sort by `lastActivityAt` (older first — more stale)
- **User marked done, deal gets new activity:** card returns next day even if marked done
- **AI reason generation fails:** fall back to rule-based reason

## Testing Steps

### Test 1: Basic Ranking
1. Workspace with 10 open deals, varied recency
2. Open dashboard
3. Verify: top 5 cards shown
4. Verify: most urgent (longest unanswered with viewed proposal) at top

### Test 2: Signal Weighting
1. Deal A: 10 days no activity (score +70 from staleness)
2. Deal B: 1 day with unanswered prospect message (+30) + viewed proposal (+25)
3. Verify: Deal A ranked higher
4. Deal B viewed proposal twice more → score climbs over A

### Test 3: Snooze
1. Top card: click Snooze → 3 days
2. Verify: card disappears
3. Verify: deal flagged as snoozed in DB
4. After 3d (or simulated): card returns if score still high

### Test 4: Mark Done
1. Click Mark Done on a card
2. Verify: card removed from list
3. Refresh page: still gone
4. Wait 1 day (or simulate): card returns

### Test 5: AI Reason (Pro+)
1. Pro tier workspace
2. Open dashboard
3. Verify: AI reasons specific and contextual (not template)
4. Free tier: rule-based reasons only

### Test 6: Real-time Update
1. Top card is deal X with score 75
2. New email arrives from deal X prospect
3. Verify: WebSocket triggers recalc
4. Verify: score drops (replied)
5. Verify: deal X may drop off top-5 if other deals more urgent

### Test 7: Empty State
1. Workspace with all deals snoozed or closed
2. Verify: friendly empty state shown

## Performance Targets

- Score calculation: <500ms for 100 deals
- AI reason generation (5 deals): <3s total (parallel)
- Dashboard render: <1s including cards
- Refresh latency: <500ms

## Out of Scope (v2+)

- User-customizable weights ("I care more about value than recency") — v2
- "Why is this deal NOT ranked?" explanation — v2
- Predictive close-likelihood scoring — v2
- Multi-card actions (snooze all, mark all done) — v2
- ML-tuned weights based on user's past behavior — v3+
- "Reasoning trail" expandable detail per card — v2

## Notes

- **Algorithm tuning will be ongoing:** initial weights are educated guesses. Iterate based on user feedback.
- **Caching is critical:** AI reasoning at $0.001/deal × 1000 users × 5 deals/day = $5/day. Cache 4h.
- **Score recalc triggers:** new activity, proposal view, stage change, scheduled (every 30 min)
- **WebSocket integration:** scoring service publishes "score_updated" events; dashboard subscribes
- **Reuse Opsler:** any existing event-driven processing patterns
- **Test with real users:** ranking quality is highly subjective; iterate based on "is this actually useful?" feedback
