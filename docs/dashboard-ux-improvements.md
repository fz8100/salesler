# Salesler Dashboard UX Improvements

**Status:** Backlog — to be fixed gradually during UI polish phase
**Created:** Based on dashboard screenshot review (June 2026)
**Scope:** Main dashboard screen only; other screens to be reviewed separately

---

## Priority 1 — Must Fix Before Launch

### 1.1 Move floating action buttons out of content area

**Issue:** "Voice memo" (purple) and "+ New deal" (green) floating buttons in bottom-right corner overlap content. Also competing with what appears to be a third-party chat widget ("N" icon).

**Current behavior:**

- Voice memo button covers deal entries in lists
- New deal button covers chart data
- Multiple floating elements stack and overlap

**Fix:**
Create quick actions, take reference from /opsler dashboard

**Acceptance criteria:**

- No floating elements obscure pipeline data, deals, or charts
- Primary actions (new deal, voice memo) accessible without scrolling
- Mobile and desktop layouts handle this differently if needed

---

### 1.2 Fix Win Rate empty state psychology

**Issue:** New users see "0%" win rate with downward/red sparkline trend, communicating failure on day 1.

**Current behavior:**

- Shows "0%" prominently for users with 0 closed deals
- Sparkline color suggests negative trend
- "0 Won | 0 Lost" subtitle reinforces emptiness

**Fix:**

- Replace "0%" with "—" or "N/A" when no closed deals exist
- Add helpful caption: "Close your first deal to see your win rate"
- Use neutral gray color (not red/orange) for empty state
- Only show actual percentage after 3+ closed deals (Won OR Lost)
- Consider hiding this entire card for users with < 5 total deals

**Acceptance criteria:**

- New users don't see a "failure" metric on day 1
- Win rate displays meaningfully only when there's data to support it
- Sparkline color matches empty state (neutral, not negative)

---

### 1.3 Add sidebar tooltips or labels

**Issue:** Left sidebar shows 5 icons with no labels. Users can't identify navigation items without clicking.

**Current behavior:**

- 5 unlabeled icons (dashboard, presumably pipeline, proposals, inbox, contacts, settings)
- No tooltips on hover
- No expand-on-hover behavior

**Fix:**

- Implement one of the following patterns:
  - **Option A (recommended):** Tooltips on hover for collapsed sidebar
  - **Option B:** Expand sidebar to show labels (250px wide instead of 80px)
  - **Option C:** Permanently show labels under icons
  - **Option D:** Hybrid — collapsed by default, expand on hover

**Acceptance criteria:**

- All 5 sidebar items have discoverable names
- First-time users can navigate without trial and error
- Hover tooltips appear within 300ms

---

### 1.4 Reduce Daily Brief height (collapsible / truncated)

**Issue:** Daily Brief takes massive vertical space, pushing other content below the fold.
we have already added a collapse button
**Current behavior:**

- 4 paragraphs of AI-generated text shown by default
- Total ~600px vertical height on desktop
- "Hey Tyler" salutation adds extra height without value
- Users must scroll significantly to see metrics below

**Fix:**

- Show only first paragraph (or first 200 characters) by default
- Add "Read more" expander to reveal full brief
- Remove "Hey Tyler" salutation (use just "Good morning" or skip greeting)
- Compact mode: show TL;DR bullet points + "View full brief"
- Add a `defaultExpanded: false` setting

**Acceptance criteria:**

- Daily Brief takes max 200px height when collapsed
- "Read more" expansion is smooth animation
- Stats cards visible without scrolling on standard laptop (1366×768+)

---

### 1.5 Improve empty state design

**Issue:** Multiple sections (Recent Activity, Today's Schedule) show large empty placeholders with dashed borders. Visually loud emptiness demoralizes new users.

**Current behavior:**

- Large dotted-border boxes
- Generic empty messaging ("No recent activity", "No meetings today")
- Take significant vertical space
- Multiple empty states stacked = page feels empty/broken

**Fix:**

- Reduce empty state container size by 50% (smaller padding, smaller icons)
- Replace generic messages with helpful, encouraging copy:
  - "No recent activity" → "Your activity will show here as deals progress"
  - "No meetings today" → "Free day! Use it for outreach 🎯" (or similar)
- Consider collapsing empty sections by default with "Show" toggle
- For brand new users (no data anywhere), show onboarding hints instead

**Acceptance criteria:**

- Empty states feel encouraging, not failure-coded
- Empty containers don't dominate the page visually
- New users see suggestions for next actions, not blank states

### 1.6 Ensure date correctness

Users can be from any country, so we need to ensure correct date is -

1. set/stored in backend
2. shown on UI
3. used in calendar post method
4. all dates should be consistend for all users.

---

## Priority 2 —

### 2.1 Show channel signals on deals

**Issue:** Dashboard doesn't reflect multi-channel positioning. Looks like email-only CRM.

**Current behavior:**

- Deal entries show name, value, "No activity for X days"
- No indication of which channel last activity came from
- 4-channel wedge (Gmail/Slack/X/LinkedIn) not surfaced

**Fix:**

- Add channel icon next to deals in "Needs Attention" section
  - Example: "Faiz — SaaS integration partnership 📧" (Gmail)
  - Example: "Sarah — Marketing tool 💼" (LinkedIn)
- In Recent Activity, show channel for each event
- In Reminders, show "Last activity via [channel]"
- Use channel icons consistently: Gmail (envelope), Slack (Slack logo), X (X logo), LinkedIn (LinkedIn logo)

**Acceptance criteria:**

- Every deal/activity item shows its source channel
- Channel icons match brand guidelines for each platform
- Multi-channel positioning visible at a glance on dashboard

---

### 2.2 Add skeleton loading states

**Issue:** Loading states not yet implemented (per existing plan).

**Current behavior:**

- Likely shows blank or spinners during load
- Layout shifts when content arrives

**Fix:**

- Implement skeleton components for all dashboard sections:
  - Hero banner skeleton
  - Stat card skeletons (4)
  - Daily Brief skeleton
  - Chart skeletons
  - List item skeletons (Needs Attention, Reminders)
- Match skeleton dimensions to final rendered content (prevents layout shift)
- Use subtle shimmer animation (not aggressive)
- Show skeleton if data takes >200ms to arrive

**Acceptance criteria:**

- No layout shift when content loads
- Skeleton states match real content dimensions
- Loading feels intentional, not broken

---

### 2.3 Mobile responsive pass

I have tested and found some cards, components are breaking on mobile device. Needs redesign.

**Current behavior:** Unknown on mobile

**Fix:**

- Audit dashboard on these breakpoints:
  - Mobile: 375px (iPhone SE)
  - Mobile: 414px (iPhone Plus)
  - Tablet: 768px (iPad portrait)
  - Tablet: 1024px (iPad landscape)
  - Desktop: 1280px+
- Specific items to test:
  - Sidebar collapses to bottom nav or hamburger on mobile
  - Stat cards stack 2x2 or 1x4 on mobile
  - Daily Brief readable on small screen
  - Charts adapt or simplify
  - Floating buttons don't block content on mobile

**Acceptance criteria:**

- All dashboard sections usable on iPhone SE (375px)
- No horizontal scroll on any breakpoint
- Touch targets ≥44px on mobile

---

### 2.4 Clarify regeneration counter

**Issue:** "3 regenerations per day" text is ambiguous. Is it a quota? Remaining count? Per-day limit?

**Current behavior:**

- Subtle text "3 regenerations per day"
- Unclear if 3 used or 3 remaining

**Fix:**

- Replace with explicit copy: "Regenerate (3 left today)" or "2 of 3 daily regenerations used"
- Show counter in button label: "Regenerate (3)" with countdown
- After limit reached: disable button + show "Resets at midnight" tooltip
- Track reset time and show countdown if user hits limit

**Acceptance criteria:**

- Counter clearly shows remaining regenerations
- User knows when limit resets
- Disabled state explains why button is unavailable

---

### 2.5 Improve Proposals donut chart

**Issue:** Donut chart with single segment (just "Sent: 1") doesn't serve as visualization.

**Current behavior:**

- Blue donut with "1 Total" in center
- Only shows "Sent: 1" status
- Donut is misleading (no actual proportion shown)

**Fix:**

- Replace donut with stat card when only one status exists
- Or: show projected segments (Sent / Viewed / Accepted) with zero values
- Or: hide donut until 2+ statuses exist; show as list
- Donut should communicate proportion, not just count

**Acceptance criteria:**

- Visualization matches data complexity
- Single-status data shown as text/number, not chart
- Charts only render when they add visual value

---

## Priority 3 — Nice to Have

### 3.1 Hover states on clickable elements

**Issue:** Unclear which elements are clickable from visual cues.

**Fix:**

- Add hover states (background color shift, cursor change) to:
  - Stat cards (if they navigate to detail views)
  - Deal entries in lists
  - "Draft Reply" / "Snooze" / "Dismiss" actions
  - Sidebar items
  - Tab navigation (when added)
- Hover should be subtle but discoverable

---

### 3.2 Keyboard shortcuts visibility

**Issue:** ⌘K shown in search but other shortcuts hidden.

**Fix:**

- Add `?` keyboard shortcut to open shortcut help modal
- Show shortcut hints in tooltips ("New deal (⌘N)")
- Document all shortcuts in /help/keyboard-shortcuts
- Common shortcuts to add:
  - ⌘K — Search (already shown)
  - ⌘N — New deal
  - ⌘M — Voice memo
  - ⌘/ — Help

---

### 3.3 Date format consistency

**Issue:** Mixed date formats ("Jun 7" vs "Tuesday, June 9").

**Fix:**

- Establish format hierarchy:
  - **Long form** (hero banner only): "Tuesday, June 9"
  - **Medium form** (cards/sections): "Jun 9, 2026"
  - **Short form** (lists/timeline): "Jun 9" or "Today" / "Yesterday"
  - **Relative** (recent items): "6 days ago", "2 hours ago"
- Apply consistently across dashboard

---

### 3.4 "Needs follow-up" tag prominence

**Issue:** "Needs follow-up" gray text next to deal names is too subtle.

**Fix:**

- Either make it a colored badge (orange/amber for urgency)
- Or remove it since "Draft Reply" CTA already implies follow-up needed
- Don't have two indicators saying the same thing weakly

---

### 3.5 Stat card titles uppercase consistency

**Issue:** Mixed casing in section titles (some "TITLE CASE", some "UPPERCASE", some "lowercase").

**Fix:**

- Standardize to one style:
  - Recommended: "Total Pipeline" (Title Case)
  - Or: "TOTAL PIPELINE" (UPPERCASE with letter-spacing)
- Apply consistently to all card headers

---

## Priority 4 — Strategic Improvements

### 4.1 First-30-days view

**Issue:** Dashboard optimized for users with rich data; new users see lots of zeros and empty states.

**Fix:**

- Detect user age (account < 30 days) and show different dashboard
- Replace metrics with onboarding tasks:
  - "Connect Gmail" ✓
  - "Connect Calendar" ✓
  - "Install Chrome extension"
  - "Create your first deal"
  - "Send your first AI proposal"
- Show progress through these instead of stats
- Transition to full dashboard after 30 days or 5+ deals

---

### 4.2 Progressive disclosure of advanced features

**Issue:** All features visible from day 1 can overwhelm new users.

**Fix:**

- Hide advanced features (voice memos, brand voice tuning, smart reminders) until user has used basics
- Surface features contextually as user matures
- Use "feature discovery" prompts: "You've sent 5 proposals — try voice memos to capture meeting notes!"

---

### 4.3 Customizable dashboard widgets

**Issue:** Fixed dashboard layout doesn't fit all users.

**Fix (defer to v1.5+):**

- Let users hide/show sections
- Reorder priority of sections
- Save layout preferences
- Not critical for launch

---

## Implementation Order Suggestion

If implementing gradually, recommended order:

1. **Week 1:** Fix Priority 1 items (floating buttons, win rate, sidebar labels, daily brief height, empty states)
2. **Week 2:** Add skeleton loading + mobile responsive pass
3. **Week 3:** Channel signals on deals, regeneration counter, donut chart fix
4. **Week 4:** Polish items (hover states, dates, shortcuts)
5. **Post-launch:** First-30-days view, progressive disclosure

---

## Notes

- This list covers dashboard only. Other screens (pipeline, deals, contacts, inbox, settings) need separate review.
- Items are independent — can be tackled in any order based on team capacity
- Each item should be a separate commit/PR for cleaner review
- Test with real user scenarios after each fix to validate UX improvement
- Document any changes in user-facing release notes

## Open Questions

1. Is the "N" icon in bottom-right intentional or a third-party widget that needs removal?
2. Are there specific design tokens already defined for empty states, or do these need to be created?
3. Should mobile experience match desktop functionality 1:1, or have simplified mobile-first flows?
4. Is the floating Voice Memo button position validated through user testing, or should we move it without concern?
