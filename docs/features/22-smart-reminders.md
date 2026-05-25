# Feature: Smart Reminders

**Category:** AI / Pipeline
**Tier availability:** Solo, Pro, Team
**Status:** v1
**Build sprint:** Sprint 3
**Related screens:** Screen 08 (Dashboard), Screen 10 (Deal Detail), Notifications
**Dependencies:** Auto-Built Pipeline, Email Classification, EventBridge

---

## Overview

AI-driven nudges that surface deals slipping through cracks. Detects patterns like: "no activity for 5 days on a deal in Proposal stage", "prospect viewed proposal but didn't reply for 3 days", "calendar meeting passed but no follow-up sent". Surfaces as Needs Attention cards on dashboard + optional email/push notifications. Replaces manual reminder-setting.

## Goals

- **Business:** Sticky feature; users return for surfaced action. Reduces churn risk (don't miss deals).
- **User:** Never forget a follow-up. Reminders feel earned, not nagging.
- **Differentiation:** Most CRMs require manual reminders. Auto-triggered AI reminders are rare.

## User Stories

- As a user, I want to be reminded when a deal hasn't moved for too long.
- As a user, I want reminders tuned to deal stage (not all stages need same cadence).
- As a user, I want to snooze a reminder without losing track.
- As a user, I want to mark a reminder done when I act on it.
- As a user, I want reminders in my morning brief + dashboard.

## Detailed Behavior

### Reminder Types

1. **Stale deal:** No activity in deal for N days (N varies by stage)
2. **Proposal viewed, no reply:** Prospect viewed proposal, no response in 3 days
3. **Meeting passed, no follow-up:** Calendar event ended, no follow-up email sent in 24h
4. **High-value deal stalled:** Value > $5K, no activity 5 days, regardless of stage
5. **Re-engagement window:** Previous lost deal, 90 days passed, opportunity to re-engage (V1.5)

### Stage-aware Cadence

Default thresholds (configurable in V1.5):
- **Lead:** Activity expected within 7 days
- **Qualified:** 5 days
- **Proposal:** 4 days
- **Negotiation:** 3 days
- **Closed Won/Lost:** No reminders (terminal)

### Detection Engine

- Runs as scheduled EventBridge job every 4 hours
- For each active deal:
  - Compute hours since last activity
  - Compare against stage threshold
  - If exceeds → generate reminder
  - Skip if already reminded in last 24h (avoid spam)
  - Skip if snoozed

### Reminder Presentation

**On dashboard (Needs Attention cards):**
- Top 3-5 deals flagged
- Each card shows: deal name, reason ("No reply for 4 days"), suggested action
- Click → opens deal detail

**In daily brief (Pro+):**
- AI summarizes top reminders into natural language
- "Acme has been quiet for 5 days since you sent the proposal..."

**Notification (email + in-app):**
- Optional per-user setting
- "You have 3 deals needing attention" daily digest

### Suggested Actions

For each reminder type, AI suggests:
- Stale deal → "Send a check-in email" (with AI draft option)
- Proposal viewed no reply → "Ask if they have questions on pricing"
- Meeting passed → "Send recap with next steps"

### User Actions on Reminder

- **Address:** Click reminder → open deal → take action → reminder auto-dismisses
- **Snooze:** 1 day / 3 days / 1 week / custom
- **Dismiss:** Don't remind again for this deal at this stage
- **Mark deal as paused:** No reminders until manually resumed

### Snooze Behavior

- Snoozed reminders hidden until snooze expires
- Snoozed count visible ("3 snoozed")
- Snooze expires → reminder reappears
- Max 3 snoozes per reminder (then must address or dismiss)

### "Don't remind me about this deal" Pattern

- Three reasons:
  - Deal is on hold (paused)
  - User has it under control (won't forget)
  - Reminder logic was wrong for this deal

Captured for AI learning (V2 fine-tune cadence per user).

## Acceptance Criteria

### Detection
- [ ] EventBridge job runs every 4 hours
- [ ] Each active deal evaluated against stage threshold
- [ ] Reminder created when threshold exceeded
- [ ] Duplicate detection: no reminder if same reminder fired in last 24h
- [ ] Snoozed reminders excluded
- [ ] Closed/lost deals excluded

### Presentation
- [ ] Dashboard Needs Attention shows top 5 reminders
- [ ] Reminder shows: deal name, reason, age (e.g., "4 days quiet")
- [ ] Suggested action visible
- [ ] Click reminder → opens deal detail
- [ ] Brief (Pro+) includes reminders in narrative form

### User Actions
- [ ] Snooze: 1d / 3d / 7d / custom date options
- [ ] Dismiss: hides reminder; won't recur for this deal at this stage
- [ ] Address (implicit): user takes action (sends email, advances stage) → reminder auto-clears
- [ ] Max 3 snoozes enforced

### Notifications
- [ ] Daily digest email (opt-in setting)
- [ ] In-app notification badge for new reminders
- [ ] Free tier: NO email digest (in-app only)
- [ ] Solo+ tier: email digest available

### Stage-aware Cadence
- [ ] Lead stage threshold 7 days
- [ ] Qualified: 5 days
- [ ] Proposal: 4 days
- [ ] Negotiation: 3 days
- [ ] Custom stages: inherit "qualified" default

### Proposal-Specific Reminders
- [ ] Proposal viewed without reply → reminder after 3 days
- [ ] Proposal expiring soon (< 5 days) → reminder
- [ ] Proposal accepted but no kickoff → reminder after 7 days (V1.5)

### Meeting Follow-up
- [ ] Calendar event ended, no follow-up email sent in 24h → reminder
- [ ] Detection via calendar + email correlation

### Performance
- [ ] Detection job completes in <60s for 10K active deals
- [ ] Reminder generation: <500ms per deal
- [ ] Dashboard render: <500ms with reminders loaded

### Adaptive (V1.5+)
- [ ] V1: fixed cadence
- [ ] V1.5: user can adjust per-stage cadence in settings
- [ ] V2: AI learns from snooze patterns

## API Contracts

```
GET /api/reminders
Query:    ?status=active|snoozed|dismissed
Response: { reminders: [...] }

POST /api/reminders/[id]/snooze
Request:  { snoozeUntil: ISO_date }
Response: { reminder }

POST /api/reminders/[id]/dismiss
Response: { success }

POST /api/reminders/[id]/address
Response: { success }
# (typically not called directly; auto-dismissed by user activity)

GET /api/dashboard/needs-attention
Response: { reminders: [...], totalCount }

# Internal trigger
POST /internal/reminders/detect
# Runs hourly via EventBridge; not user-facing
```

## Data Model

```
Reminder
PK: WORKSPACE#[wsId]
SK: REMINDER#[reminderId]
Attributes:
  - dealId
  - userId (deal owner)
  - type: 'stale_deal' | 'proposal_no_reply' | 'meeting_no_followup' | 'high_value_stalled' | 're_engagement'
  - reason: human-readable explanation
  - suggestedAction: { type, text, dealContext }
  - createdAt
  - snoozeUntil (nullable)
  - dismissedAt (nullable)
  - addressedAt (nullable)
  - snoozeCount: 0-3
  - status: 'active' | 'snoozed' | 'dismissed' | 'addressed'
GSI1: by userId + createdAt (user's active reminders)
GSI2: by dealId (dedup, detection)

ReminderConfig (workspace settings; V1.5 per-user)
PK: WORKSPACE#[wsId]
SK: REMINDER_CONFIG
Attributes:
  - stageCadenceDays: { lead: 7, qualified: 5, proposal: 4, negotiation: 3 }
  - emailDigestEnabled: bool
  - digestTime: '09:00'
  - includeWeekends: bool
```

## AI Prompts

For natural-language reminder summaries in daily brief (used by Feature 15):

```
System: Summarize the top 3 deal reminders into 2-3 sentences for a morning brief.
Be specific, mention deal name + age + suggested action.

User: Reminders today:
{reminders_json}

Output: a short prose paragraph.

Model: claude-sonnet-4.5 (or shared with brief generation; same model)
Max tokens: 200
```

Detection itself is deterministic (no LLM needed). LLM only used for surfacing language.

## Edge Cases

- **User just changed deal stage:** Don't fire reminder for 24h after stage change (give it breathing room).
- **Deal owner OOO (calendar shows vacation):** Pause reminders during vacation (V1.5).
- **Activity = inbound email but no reply by user:** Counts as "activity" for detection? No — only outbound or explicit user action counts. (Inbound IS the trigger for follow-up reminder.)
- **High-value threshold $5K vs user's typical deal $500:** Per-workspace adaptive (V1.5 calculate from median).
- **Reminders piling up (10+):** Group by category; show "5 stale deals" as one card; expandable.
- **User addresses reminder by phone call (no digital trail):** They must manually click "Mark addressed" or change deal stage.
- **Reminders for archived deals:** Skip.
- **Deal owner not workspace owner:** Reminder goes to deal owner, not workspace owner.
- **Weekend reminders:** Configurable (default skip Sat/Sun).

## Testing Steps

### Test 1: Stale Deal Detection
1. Create deal in Proposal stage 5 days ago (no activity)
2. Wait for detection job (or trigger manually)
3. Verify: reminder created
4. Verify: visible on dashboard
5. Verify: reason "No activity for 5 days in Proposal stage"

### Test 2: Proposal Viewed No Reply
1. Send proposal, prospect views (event captured)
2. 3+ days pass with no reply
3. Verify: reminder created
4. Verify: suggested action "Ask about pricing/objections"

### Test 3: Meeting Follow-up
1. Calendar event ends at 11 AM
2. 25 hours pass, no email to attendee
3. Verify: reminder fires
4. Verify: suggested action "Send recap"

### Test 4: Snooze
1. Reminder appears
2. Click snooze → 3 days
3. Verify: reminder hidden from dashboard
4. After 3 days
5. Verify: reminder reappears

### Test 5: Auto-Dismiss on Action
1. Reminder for Acme deal
2. User sends email to Acme contact
3. Within 5 min
4. Verify: reminder auto-dismissed (status: addressed)

### Test 6: Dismiss Permanently
1. Reminder for Beta deal
2. Click "Dismiss"
3. Verify: removed
4. Next detection cycle
5. Verify: same reminder type NOT recreated for 7 days minimum

### Test 7: Daily Digest
1. Pro user opts into email digest
2. Cron at 9 AM next day
3. Verify: email sent with 3 reminders summarized
4. Verify: clicks track in analytics (V1.5)

### Test 8: Free Tier
1. Free user
2. Verify: in-app Needs Attention shows reminders
3. Verify: NO email digest option visible (Pro feature)

### Test 9: Stage Cadence
1. Deal in Lead stage, 6 days no activity
2. Verify: NO reminder (threshold 7 days)
3. 1 more day passes
4. Verify: reminder fires

### Test 10: Snooze Cap
1. Reminder snoozed 3 times
2. Try to snooze again
3. Verify: only "Dismiss" or "Address" options

### Test 11: Concurrent Reminders
1. Deal has both stale + proposal-viewed reminders
2. Verify: only most relevant shown (priority order)
3. Or: grouped as single card with both reasons (UX choice)

## Performance Targets

- Detection job: complete in <60s for 10K deals
- Reminder API: <500ms
- Dashboard with reminders: <500ms render
- Email digest send: <5s per user

## Out of Scope (v2+)

- Per-user adjustable cadence (V1.5)
- AI-learned cadence based on snooze patterns (V2)
- Reminders for specific contacts (V2)
- Reminders attached to tasks (V1.5 with explicit tasks)
- Slack notification (V1.5 if Slack integrated)
- Push notification (V1.5 with PWA push)
- Smart reminders for re-engaging lost deals (V1.5)
- Vacation auto-pause (V1.5 via calendar)
- Team-level visibility ("Bob has 5 reminders") (V2)
- Reminder analytics dashboard (V2)

## Notes

- **Cadence is the hard part:** too aggressive = nag fatigue; too soft = miss deals. Start with defaults; tune from user feedback.
- **Don't fire on activity = "I read the email":** must be substantive (reply sent, stage changed, note added, proposal sent).
- **Suggested actions are the magic:** generic "follow up" reminders are noise. Specific "ask about pricing" reminders feel intelligent.
- **Use Sonnet for suggested action wording, Haiku for detection summaries:** balance cost.
- **Deal owner matters in Team tier:** route reminder to the assigned user, not workspace owner.
- **Detection runs every 4h, but stale thresholds are days:** plenty of headroom for accuracy.
- **EventBridge schedule rule: `rate(4 hours)`** triggers Lambda → batches workspaces.
- **Reuse from Opsler:** cron job patterns; notification preferences UI.
- **First-time reminder for new user:** wait until they have 3+ deals (avoid empty product).
