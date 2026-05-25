# Feature: AI Daily Morning Brief

**Category:** AI / Dashboard
**Tier availability:** Pro, Team (gated)
**Status:** v1
**Build sprint:** Sprint 3
**Related screens:** Screen 08 (Dashboard)
**Dependencies:** Auto-Built Pipeline, Aggregated Inbox, Calendar Integration, Sonnet 4.5

---

## Overview

A personalized AI-generated summary at the top of the dashboard each morning. Says: "Here's what matters today." Covers urgent follow-ups, today's meetings, deals slipping, recent wins. The product's daily ritual hook — gives Pro+ users a reason to open the app every morning.

## Goals

- **Business:** Major Pro/Team tier upsell — "Wake up to a sales coach"
- **User:** Triage daily priorities in 30 seconds without reading every email
- **Differentiation:** No CRM has personalized AI summaries of THIS user's sales context

## User Stories

- As a Pro user, I want a morning summary so I know exactly what to focus on
- As a busy user, I want the brief in 2-3 paragraphs (skimmable, not a wall of text)
- As a user, I want each insight to be actionable (click to do something about it)
- As a user, I want to choose what time the brief is generated

## Detailed Behavior

### Generation Schedule
- Generated daily, per user, at 6 AM in user's timezone (default; configurable in settings 5 AM–9 AM)
- Background EventBridge cron job picks up users with `dailyBriefEnabled: true`
- Output saved to user's dashboard + sent via email (if enabled)

### Brief Structure
A short narrative summary (200-400 words), broken into mini-sections:

1. **Greeting:** "Good morning, [name]. Here's what matters today."
2. **Priority section:** 1-3 deals that need attention today, with reasoning
3. **Schedule mention:** if calendar has sales meetings today
4. **Activity highlights:** new replies, proposal views, recent wins (positive reinforcement)
5. **Closing:** subtle suggestion ("Start with X")

Example:
> Good morning, Faiz. Here's what matters today.
>
> **Acme Corp** is your most urgent. They viewed your proposal 3 times yesterday but haven't replied — they're likely deciding. A quick "any questions on pricing?" might unstick it.
>
> You have a 10 AM call with **Beta Industries**. They asked about integration scope last week; have a one-pager ready.
>
> Good news: **Gamma Solutions** signed yesterday ($24K) — congrats. Three new prospect emails came in overnight; review the Acme reply first since it's stage-moving.

### UI Treatment
- Top of dashboard, distinct visual treatment
- Rich rendering (bold names, hyperlinked to deals)
- "Generated at [time]" + "Regenerate" button
- Collapse/expand option (some users want it quick)

### Email Delivery (Optional)
- User can opt-in to receive brief via email at generation time
- Plain text + HTML version
- Same content as in-app

### Personalization Data
Inputs to AI:
- User's open deals (top 20 by activity)
- Today's calendar events
- Recent inbox activity (last 24h)
- Recent wins/losses (last 7d)
- Workspace brand voice settings (tone)

## Acceptance Criteria

### Generation
- [ ] Generated daily at user's chosen time (default 6 AM in user TZ)
- [ ] Skipped if user has no activity in last 7d (don't generate empty briefs)
- [ ] Brief length: 200-400 words
- [ ] Includes at least 1 priority deal with specific reasoning
- [ ] References real entities (deal names, contact names from user's data)
- [ ] No hallucinated facts (verify against source data)
- [ ] Generated within 10s

### Display
- [ ] Visible at top of dashboard
- [ ] Rich rendering (bold, links to deals/contacts)
- [ ] Timestamp shown
- [ ] Regenerate button (rate-limited: 3/day)
- [ ] Collapse state remembered per user

### Email Delivery
- [ ] Opt-in toggle in /settings/profile
- [ ] Sent at generation time
- [ ] HTML + plain text versions
- [ ] Subject: "Your daily brief — [date]"
- [ ] Unsubscribe link in footer

### Tier Gating
- [ ] Free/Solo: dashboard shows "Upgrade to Pro for AI Daily Brief" placeholder
- [ ] Pro/Team: brief generated and displayed

### Personalization
- [ ] Brand voice tone honored (professional, friendly, etc.)
- [ ] User's first name used in greeting
- [ ] References real deals/contacts by name
- [ ] Adapts to recent activity patterns

### Edge Cases Handling
- [ ] No deals: brief gracefully says so, suggests checking inbox
- [ ] No activity in 7d: skip generation
- [ ] AI generation fails: show fallback ("Couldn't generate brief; try again")

### Performance
- [ ] Generation: <10s per user
- [ ] Cost: <$0.05 per brief (Sonnet with prompt caching)
- [ ] Daily volume: support 10K users/day at scale

## API Contracts

```
GET /api/dashboard/daily-brief
Response: {
  brief: { content, generatedAt, structuredData: { priorityDeals, todaysMeetings, recentWins } },
  ttl: 24h
} | { available: false, reason: 'tier_required' | 'not_generated_yet' | 'no_activity' }

POST /api/dashboard/daily-brief/regenerate
Response: { brief }
Errors:   429 { code: 'rate_limit' }

PATCH /api/user/daily-brief-settings
Request:  { enabled?, generationTime? ("06:00"), emailDelivery? }
Response: { settings }
```

## Data Model

```
DailyBrief
PK: WORKSPACE#[id]
SK: BRIEF#[userId]#[date]
Attributes:
  - userId
  - date (YYYY-MM-DD in user TZ)
  - content (markdown/HTML)
  - structuredData: {
      priorityDeals: [{ dealId, reason }],
      todaysMeetings: [{ eventId, time }],
      recentWins: [{ dealId, value }]
    }
  - generatedAt
  - model: 'sonnet-4.5'
  - cost (cents)
  - regenerationCount
TTL: 30 days

UserSettings (additions)
Attributes:
  - dailyBriefEnabled: bool (default true for Pro+)
  - dailyBriefTime: string ("06:00" 24h format)
  - dailyBriefEmail: bool (default false)
```

## AI Prompt

```
System: You are a sales coach generating a daily morning brief for a founder.
Style: Direct, encouraging, specific. Like a smart assistant who reviewed everything overnight.

Structure:
1. Greeting with first name (warm but brief)
2. 1-3 priority deals with WHY they need attention (specific reasoning, not generic)
3. Today's calendar (if any sales-relevant meetings)
4. Recent positive notes (wins, engagement)
5. Subtle suggestion of where to start

Tone: {workspace_brand_voice}
Length: 200-400 words total
Use **bold** for names and key facts (rendered in markdown).

Never:
- Invent facts not in the data
- Be sycophantic or generic
- Use exclamation points excessively
- Output anything outside the brief

User context:
First name: {first_name}
Today (user TZ): {date}, {day_of_week}

Open deals (top 20 by activity):
{deals_with_recent_activity_summary}

Today's meetings:
{calendar_events_today}

Inbox (last 24h):
{recent_inbox_summary}

Recent wins/losses (7d):
{recent_closes}

Notable signals:
{slipping_deals_count}, {proposal_views_count}, {unanswered_emails_count}

Model: Sonnet 4.5
Max tokens: 600
Prompt caching: yes (system prompt)
Temperature: 0.4 (slight variation for tone)
```

## Edge Cases

- **First-time user, no data:** brief = "Welcome to your dashboard. Once you have activity, this brief will summarize what matters each morning."
- **User on vacation (no activity):** skip generation; resume when activity returns
- **All deals are in Closed Won/Lost:** brief celebrates wins, suggests prospecting
- **Generation time hits during sync (sync incomplete):** wait up to 30 min for sync, then generate with available data
- **AI model API down:** queue retry; if still failing in 1h, show fallback
- **User regenerates 3 times same day:** rate-limit hit, friendly message
- **User changes timezone:** next generation uses new TZ
- **Daylight savings:** scheduler aware of TZ changes

## Testing Steps

### Test 1: Generation Trigger
1. Pro user with 10 active deals
2. Manually trigger generation (or wait for scheduled time)
3. Verify: brief generated and stored
4. Verify: dashboard shows brief on next load

### Test 2: Content Quality
1. Generate brief for test user with known data
2. Verify: references real deal names (no hallucinations)
3. Verify: includes priority + meetings + wins sections
4. Verify: 200-400 words

### Test 3: Tier Gating
1. Free user opens dashboard
2. Verify: placeholder with "Upgrade to Pro" CTA, no brief
3. Upgrade to Pro
4. Verify: brief generates and appears

### Test 4: Email Delivery
1. Enable email delivery in settings
2. Wait for generation time
3. Verify: email arrives within 5 min of generation
4. Verify: HTML + plain text both work

### Test 5: Regenerate
1. Click Regenerate button
2. Verify: new brief generated (may differ slightly from previous due to temperature)
3. Click 4 times in a day
4. Verify: 4th attempt blocked (rate limit), 5th allowed next day

### Test 6: No Activity Skip
1. User with no activity in 7 days
2. Wait for scheduled time
3. Verify: NO brief generated (not even empty one)
4. Verify: dashboard shows "No activity to summarize" instead

### Test 7: Timezone Handling
1. User in IST (UTC+5:30), generation time 6 AM
2. Generated at 00:30 UTC
3. Verify: timestamp correct in user's local time
4. Change user TZ to PST
5. Verify: next generation at 6 AM PST

## Performance Targets

- Generation: <10s
- Cost: <$0.05 per brief
- Daily generation throughput: scale to 10K users (parallelized)

## Out of Scope (v2+)

- Voice version (audio brief, read aloud) — v2
- Weekly summary in addition to daily — v2
- Customizable sections (user picks which to include) — v2
- Action item completion tracking (mark "done" on suggestions) — v2
- Multi-user team brief (for managers) — v2
- Slack delivery of brief — v2
- A/B test different prompt styles — v1.5

## Notes

- **The brief MUST be specific** — generic AI fluff erodes trust instantly. Reference real names, real numbers.
- **Tone matters** — match user's brand voice settings (Feature 23)
- **Cost watch:** $0.05/brief × 10K daily users = $500/day = $15K/mo. Acceptable at Pro pricing.
- **Generation timing optimization:** stagger to avoid hot-burst on the AI API; randomize within user's preferred hour
- **First brief experience:** when user first crosses to Pro, generate immediate brief as "wow" moment
- **Prompt caching is critical:** system prompt ~500 tokens, cached saves 90%
- **Length tuning:** 200-400 words tested as readable in <60s; longer feels overwhelming
- **Reuse Opsler:** any existing AI streaming patterns
