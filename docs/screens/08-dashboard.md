# Screen 12: Dashboard (Home)

**Route:** `/app` (or `/`)
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.1
**Type:** App (primary screen)

## Purpose

The daily morning ritual. First screen users see when logging in. Surfaces AI-curated daily brief, deals needing attention, and quick actions. THE habit-forming surface — must be useful within 10 seconds of viewing.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│ [Side Nav]    Main Content Area                  [Notif] [👤]│
│              ┌────────────────────────────────────────────┐  │
│              │  GREETING + AI DAILY BRIEF                 │  │
│              │  "Good morning, John. You have 3 deals..."│  │
│              ├────────────────────────────────────────────┤  │
│              │  NEEDS ATTENTION (3-5 deals)               │  │
│              │  ┌──────┐ ┌──────┐ ┌──────┐                │  │
│              │  │ Deal │ │ Deal │ │ Deal │                │  │
│              │  └──────┘ └──────┘ └──────┘                │  │
│              ├────────────────────────────────────────────┤  │
│              │  TODAY'S SCHEDULE                          │  │
│              │  [Calendar events list]                    │  │
│              ├────────────────────────────────────────────┤  │
│              │  PIPELINE SNAPSHOT                         │  │
│              │  [4 stat cards]                            │  │
│              ├────────────────────────────────────────────┤  │
│              │  RECENT ACTIVITY                           │  │
│              │  [Live feed]                               │  │
│              └────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
[Floating Quick Actions: 🎙 New voice memo • ➕ New deal]
```

## Sections

### Section 1: Greeting + AI Daily Brief

**Purpose:** Set context for the day with AI summary.

**Components:**
- Greeting: "Good morning, [First name]" (or "Good afternoon" / "Good evening" based on time)
- Day + date: "Monday, May 26"
- AI-generated brief paragraph (Sonnet 4.5):
  - Generated once per day per user, cached
  - Example: "You have 3 deals needing follow-up today. The Anvil Industries deal looks like it's slipping — last reply was 8 days ago. Your 2pm with Acme Corp should be your top focus. You sent 5 proposals last week and 2 are still pending review."
- "Regenerate" button (small, subtle) — for users who want a fresh take
- Last generated timestamp

**Behavior:**
- Brief auto-generated at user's "morning" timezone time (default 7am local)
- Cached in DynamoDB with TTL until next morning
- Manual regenerate respects rate limit (max 5/day per user)
- Real-time updates via WebSocket if significant events occur (deal closed, urgent proposal viewed)

**Data needs:**
- User's deals with last activity
- Recent proposals
- Today's calendar events
- Last 7 days metrics

**API:**
- `GET /api/dashboard/brief` — returns current brief
- `POST /api/dashboard/regenerate-brief` — forces regeneration

### Section 2: Needs Attention

**Purpose:** Show 3-5 highest-priority deals that need user action today.

**Components:**
- Section heading: "Needs your attention"
- Horizontal scrolling cards (3-5 visible on desktop):
  - Deal name, company
  - Value
  - Reason chip (AI-generated): "Hasn't replied in 5d" / "Proposal viewed 3x" / "Meeting today" / "Stage stuck 14d"
  - Last contact info
  - Action button: "Draft follow-up" or "Open deal"

**Behavior:**
- Click card → opens deal detail (Screen 14) in side panel or new page
- Click "Draft follow-up" → opens AI Draft Modal with pre-loaded context
- Cards refresh every 30 minutes via background job
- Dismissed deals: snoozable for 1 day / 3 days / 1 week

**Ranking algorithm (server-side):**
- Score = (deal_value × 0.3) + (days_dormant × 0.2) + (proposal_engagement × 0.3) + (stage_velocity × 0.2)
- Highest scored shown first
- Filter: only deals in active stages (not Closed Won/Lost)

**API:**
- `GET /api/dashboard/needs-attention` — returns ranked list
- `POST /api/deals/[id]/snooze` — snooze for N days

### Section 3: Today's Schedule

**Purpose:** Surface calendar meetings linked to deals.

**Components:**
- Section heading: "Today" + date
- List of calendar events (chronological):
  - Time, duration
  - Title
  - Attendees (avatars)
  - Linked deal indicator (if AI matched it)
  - Pre-meeting actions: "Prep notes" / "Review deal" / "Record voice memo after"
- Empty state: "Nothing scheduled today"

**Behavior:**
- Click event → opens linked deal OR Calendar event detail modal
- "Prep notes" → opens deal with AI-suggested prep summary
- Background job runs daily at midnight (user TZ) to sync calendar for the day

**API:**
- `GET /api/dashboard/today-schedule` — returns events for today
- `GET /api/calendar/events?date=[date]` — fetches calendar for specific date

### Section 4: Pipeline Snapshot

**Purpose:** Quick health-check of business at a glance.

**Components:**
- 4 stat cards horizontally:
  1. **Total Pipeline Value** — $ amount, % change vs last week
  2. **Deals This Week** — count of new deals
  3. **Proposals Sent (7d)** — count sent in last 7 days
  4. **Win Rate (30d)** — percentage, with sample size

**Behavior:**
- Each card clickable → filters Pipeline screen by relevant view
- Number animates in on load (subtle count-up)
- Tooltip on hover with explanation

**API:**
- `GET /api/dashboard/stats` — returns all four metrics

### Section 5: Recent Activity

**Purpose:** Live feed of what's happening across deals.

**Components:**
- Section heading: "Recent activity"
- Vertical feed of events (last 10-15):
  - Each event: icon (channel), description, time-ago, deal link
  - Examples:
    - 📧 "John replied to your follow-up on Anvil Industries — 5 min ago"
    - 👁 "Proposal 'Q3 Services' viewed by alex@acme.com — 12 min ago"
    - 📈 "Deal moved: Acme Corp → Negotiation — 1 hour ago"
    - 🎙 "Voice memo added to Anvil — 2 hours ago"
- "View all activity" link → opens full activity log (V2 has dedicated page)

**Behavior:**
- Real-time updates via WebSocket (new events slide in at top)
- Click any item → relevant deal page
- Activities aggregated from: email syncs, proposal events, deal stage changes, AI actions, team member actions

**API:**
- `GET /api/dashboard/activity?limit=15` — initial load
- `WS /api/ws/activity` — real-time stream

### Section 6: Floating Quick Actions

**Purpose:** Always-accessible primary actions.

**Components:**
- Floating button group at bottom-right of viewport
- Buttons:
  - "🎙 Record voice memo" — opens voice recorder modal
  - "➕ New deal" — opens new deal modal
  - "💬 Quick AI assist" — opens command palette (V2)
- Expandable on hover/tap (FAB-style)

**Behavior:**
- Persist across scroll
- Hides while scrolling down, shows on scroll up (mobile)
- Voice memo button → opens recorder modal (Screen TBD or in-line modal)

## Top Bar Elements

**Components:**
- **Notifications bell** (top-right): badge with unread count, click opens notification panel (slide-in)
- **User avatar menu**: dropdown with Profile, Workspace switcher, Sign out

## Empty States

**No deals yet:**
- "Your dashboard will fill up as we sync your email"
- Show sync status if running
- CTA: "Connect another email account" if sync done with 0 results

**No activity:**
- "No recent activity yet — go close some deals!"

**No calendar connected:**
- Within Today's Schedule: "Connect Calendar to see your meetings here" + button

## Loading States

- Initial load: skeleton placeholders for each section
- Daily brief: skeleton + "Generating today's brief..."
- Stat cards: skeleton numbers
- Activity feed: skeleton list items

## Error States

- Section-level error boundaries (one section's failure doesn't crash whole page)
- Failed brief: "Couldn't generate brief — retry" button
- Failed stats: "Couldn't load stats" with refresh button

## API Endpoints Summary

- `GET /api/dashboard/brief`
- `POST /api/dashboard/regenerate-brief`
- `GET /api/dashboard/needs-attention`
- `POST /api/deals/[id]/snooze`
- `GET /api/dashboard/today-schedule`
- `GET /api/dashboard/stats`
- `GET /api/dashboard/activity?limit=15`
- `WS /api/ws/activity` — real-time activity stream
- `WS /api/ws/dashboard-updates` — real-time dashboard updates

## State Management

- Daily brief: cached, manual refresh
- Needs Attention: refresh every 30 min OR on visibility change
- Activity: WebSocket stream + initial fetch
- Stats: cached for 5 min, manual refresh
- Quick actions: minimal state, opens modals

## Mobile / PWA Adaptations

- Sections stack vertically (all already vertical)
- Needs Attention cards: horizontal scroll snap
- Stat cards: 2x2 grid instead of 1x4
- Floating quick action button: bottom-center, simpler (just primary action)
- Notification panel: full-screen drawer on mobile

## Real-time Considerations

- WebSocket connection established on page load
- Subscribe to workspace's activity stream
- Updates animate in (slide-down for activity, fade for cards)
- Handle reconnection gracefully (show "Reconnecting..." indicator)

## Performance

- Critical path: render greeting + first 3 sections within 1.5s
- Defer activity feed and lower-priority sections
- Stat cards: progressive enhancement (skeleton → numbers)
- Daily brief: stream as it generates (perceived speed)

## Notes

- Dashboard is the most important page — instrument heavily with analytics
- Track time on page, sections engaged, CTAs clicked
- A/B test order of sections (Needs Attention first vs Brief first)
- Sound: subtle "ding" on new activity arrival (opt-in)
- Consider seasonal/contextual brief messaging (Mondays vs Fridays differ)
- Personalize over time: AI learns which sections user uses most, reorders
