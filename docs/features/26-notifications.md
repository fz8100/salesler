# Feature 26: Notifications System

## Overview

Unified notifications system covering in-app notifications (real-time via WebSocket), email notifications (transactional via SES), and notification preferences (per-channel, per-event-type). Tracks read/unread state, supports notification center UI, and respects user preferences (mute, digest, off).

## Goals

- **Primary:** Keep users informed of important events without overwhelming them
- **Secondary:** Granular per-event control (no all-or-nothing notifications)
- **Tertiary:** Real-time delivery for time-sensitive events (<2 seconds)

## User Stories

**As a user:**
- I want to see new email replies from prospects without checking inbox manually
- I want to know when my proposal is viewed/signed
- I want to receive daily AI brief by email AND in-app
- I want to mute notifications during deep work hours
- I want to receive a digest instead of individual notifications for low-priority events
- I want to unsubscribe from marketing emails but keep transactional ones

**As a team Owner:**
- I want to know when my team accepts invites, sends proposals, gets replies
- I want billing failure alerts immediately (not next day digest)

## Notification Types

### Critical (always sent, cannot mute)
- Billing failure
- Account security alert (login from new device, password changed)
- Workspace removal notification

### Sales Activity (in-app + email by default)
- New email from prospect (categorized by Haiku 4.5)
- Proposal viewed by prospect
- Proposal signed
- Meeting accepted (calendar invite RSVP)
- Deal slipping (AI-detected)
- Smart reminder triggered

### Team Activity (in-app by default, email optional)
- Member invited to workspace (Owner only)
- Member joined workspace
- Member removed
- Member assigned to deal
- Comment / @mention on deal (v1.5)

### AI Outputs (in-app + email by user preference)
- Daily morning brief (Pro+ only)
- Voice memo transcribed
- Action items extracted from meeting

### System (in-app + email)
- Email integration disconnected (re-auth needed)
- Calendar integration disconnected
- Slack disconnected
- AI quota approaching limit (80%)
- AI quota exceeded
- Trial ending in 3 days

### Marketing (email only, unsubscribable)
- Product updates
- Tips & tutorials
- Webinar invites

## Detailed Behavior

### In-App Notification Center

**Bell icon in app header** with unread count badge.

**Dropdown panel:**
- Tab: All / Unread (default unread)
- Notification items:
  - Icon (event type)
  - Title (e.g., "New reply from Sarah at Acme Corp")
  - Preview (1 line)
  - Timestamp (relative: "2 min ago")
  - [Mark as read] (X icon)
- Click item → navigate to relevant entity (deal, proposal, inbox)
- "Mark all as read" button at top
- "View all" link → full notifications page

**Real-time updates:**
- New notification arrives via WebSocket
- Badge count increments
- Subtle sound (if user enabled)
- Toast notification (if user not in relevant area)

### Email Notifications

**Sent via AWS SES from `notifications@product.com`**

**Templates per notification type:**
- HTML + text (multipart MIME)
- Branded header/footer (workspace logo if uploaded)
- Subject line specific to event
- One-click unsubscribe link (per category, not all)

**Example email subjects:**
- "Sarah at Acme replied to your follow-up"
- "Your proposal was signed!" 🎉
- "[Product] Daily Brief — 3 deals need attention today"
- "Your trial ends in 3 days"

### Notification Preferences

**Settings → Profile → Notifications**

Grid: rows = notification types, columns = channels (In-App, Email)
- Each cell: toggle on/off
- Defaults: in-app on, email on for high-priority; email off for low-priority

**Email frequency options (per category):**
- Real-time (default for sales activity)
- Daily digest (one summary email per day, 8 AM local)
- Weekly digest (Monday 8 AM)
- Off

**Quiet hours:**
- Time range: e.g., 8 PM - 8 AM
- In-app notifications still arrive (in center) but no toasts/sound
- Email notifications batched and sent end of quiet hours

**Per-workspace preferences:**
- Each workspace can have different prefs
- Settings stored per (user, workspace) tuple

### Notification Delivery Pipeline

```
Event Source (email arrival, proposal signed, etc.)
        ↓
NotificationDispatcher Lambda
        ↓
   ┌────┴────┐
   ↓         ↓
 In-App    Email
   ↓         ↓
WebSocket  SES
broadcast  send
```

**1. Event source publishes to EventBridge:**
- `email.received`, `proposal.signed`, `deal.slipping`, etc.

**2. NotificationDispatcher Lambda subscribes:**
- Looks up recipient(s)
- Fetches their notification preferences
- For each (channel, recipient) tuple:
  - Check if user enabled this notification type for this channel
  - Check quiet hours
  - Check digest preference
  - If real-time: dispatch immediately
  - If digest: enqueue for batch send

**3. In-app delivery:**
- Create notification record in DynamoDB
- WebSocket broadcast to recipient's connected clients
- If user offline: notification appears on next login

**4. Email delivery:**
- Build email from template + event data
- Send via SES
- Track delivery (SES delivery webhook)
- Track open/click (SES configuration set + open pixels)

**5. Digest batch:**
- Daily Lambda runs at 8 AM local time per user (timezone-aware)
- Aggregates notifications from past 24h with `frequency: digest`
- Builds single email
- Sends + clears digest queue

### Notification Categories for Unsubscribe

Each email has a single-click unsubscribe link that updates only that category:
- `?unsub=sales_activity` → mutes sales emails
- `?unsub=team_activity` → mutes team emails
- `?unsub=ai_outputs` → mutes AI emails
- `?unsub=marketing` → mutes marketing emails

**Cannot unsubscribe from:**
- Billing (legally required)
- Security
- Account management

## Acceptance Criteria

### In-App Notifications
- [ ] Bell icon shows unread count badge
- [ ] Clicking bell opens notification center dropdown
- [ ] Notifications sorted newest first
- [ ] Clicking notification navigates to entity AND marks as read
- [ ] "Mark all as read" works
- [ ] Real-time delivery via WebSocket within 2 seconds
- [ ] Toast appears for high-priority while user is active
- [ ] Sound plays if user enabled (default off)

### Email Notifications
- [ ] Real-time emails delivered within 30 seconds
- [ ] Digest emails sent at 8 AM user's local timezone
- [ ] HTML + text versions both render correctly
- [ ] Subject lines descriptive (not generic)
- [ ] One-click unsubscribe link per category
- [ ] Workspace logo in header (if uploaded)
- [ ] Reply-to address: noreply@product.com

### Preferences
- [ ] User can toggle each notification type for each channel
- [ ] User can set digest frequency per category
- [ ] User can set quiet hours
- [ ] Preferences persist across sessions
- [ ] Quiet hours respected (no toasts/sounds, emails batched)
- [ ] Per-workspace preferences supported

### Critical Notifications
- [ ] Cannot be muted (toggles disabled, "Required by policy")
- [ ] Billing failures, security alerts always sent
- [ ] Critical emails not affected by digest preferences

### Reliability
- [ ] Notification record stored before WebSocket send (durable)
- [ ] If WebSocket fails: notification appears on next login
- [ ] Email failures: logged, retried (SES retries automatic)
- [ ] Idempotency: same event → same notification (no duplicates)

## API Contracts

### GET /api/notifications
List notifications for user
```json
Query params:
- workspaceId: string (required)
- unread: boolean (filter)
- limit: number (default 20)
- cursor: string (pagination)

Response 200:
{
  "notifications": [
    {
      "id": "notif_abc",
      "type": "email_received",
      "title": "Sarah at Acme replied",
      "body": "Thanks for following up! Let's schedule...",
      "iconUrl": "/icons/email.svg",
      "linkUrl": "/inbox/email_xyz",
      "read": false,
      "createdAt": "2026-05-24T11:30:00Z",
      "metadata": {
        "dealId": "deal_123",
        "emailId": "email_xyz"
      }
    }
  ],
  "unreadCount": 5,
  "nextCursor": "..."
}
```

### POST /api/notifications/:id/read
Mark notification as read
```json
Response 200:
{
  "id": "notif_abc",
  "read": true,
  "readAt": "2026-05-24T11:45:00Z"
}
```

### POST /api/notifications/read-all
Mark all as read
```json
Request:
{
  "workspaceId": "ws_xyz"
}

Response 200:
{
  "marked": 12
}
```

### GET /api/notifications/preferences
Get current preferences
```json
Response 200:
{
  "workspaceId": "ws_xyz",
  "preferences": {
    "email_received": { "inApp": true, "email": "realtime" },
    "proposal_viewed": { "inApp": true, "email": "realtime" },
    "proposal_signed": { "inApp": true, "email": "realtime" },
    "deal_slipping": { "inApp": true, "email": "digest" },
    "smart_reminder": { "inApp": true, "email": "off" },
    "daily_brief": { "inApp": true, "email": "realtime" },
    "team_invite_accepted": { "inApp": true, "email": "off" },
    "marketing": { "inApp": false, "email": "off" }
  },
  "quietHours": {
    "enabled": true,
    "startHour": 20,
    "endHour": 8,
    "timezone": "America/Los_Angeles"
  },
  "sound": true
}
```

### PATCH /api/notifications/preferences
Update preferences
```json
Request:
{
  "preferences": {
    "email_received": { "email": "digest" }
  }
}

Response 200: { ... updated preferences ... }
```

### POST /api/notifications/unsubscribe
One-click unsubscribe (from email)
```json
Query params:
- token: string (signed token from email)
- category: string

Response 200:
{
  "unsubscribed": true,
  "category": "marketing"
}
```

## Data Model (DynamoDB Single-Table)

**Notification:**
- PK: `USER#<userId>`
- SK: `NOTIF#<timestamp>#<notifId>`
- Attributes: `workspaceId`, `type`, `title`, `body`, `iconUrl`, `linkUrl`, `metadata` (JSON), `read`, `readAt`, `createdAt`
- TTL: 90 days (auto-cleanup old notifications)
- GSI6: PK `USER#<userId>`, SK `UNREAD#<timestamp>` (for unread count query)

**Notification Preferences:**
- PK: `USER#<userId>`
- SK: `PREFS#<workspaceId>`
- Attributes: `preferences` (Map: typeKey → {inApp, email}), `quietHours` (Map), `sound`, `updatedAt`

**Digest Queue:**
- PK: `DIGEST#<userId>#<workspaceId>`
- SK: `<timestamp>`
- Attributes: `notifications` (List of notification refs)
- TTL: 25 hours (longer than max digest interval)

## Notification Dispatcher Logic

```typescript
async function dispatchNotification(event: Event) {
  const recipients = await resolveRecipients(event);
  
  for (const userId of recipients) {
    const prefs = await getPreferences(userId, event.workspaceId);
    const channels = determineChannels(event.type, prefs);
    
    if (channels.inApp) {
      const notif = await createNotification(userId, event);
      if (!isInQuietHours(prefs)) {
        await broadcastWebSocket(userId, notif);
      }
    }
    
    if (channels.email === 'realtime') {
      if (isInQuietHours(prefs)) {
        await enqueueQuietHoursEmail(userId, event);
      } else {
        await sendEmail(userId, event);
      }
    } else if (channels.email === 'digest') {
      await enqueueDigest(userId, event);
    }
    // 'off' → no email
  }
}
```

## Edge Cases

**1. User offline during real-time WebSocket send:**
- Notification still saved in DB
- Appears in notification center on next login
- Email still sent (independent channel)

**2. Duplicate events (race condition):**
- Use idempotency key: `<eventType>:<entityId>:<eventTimestamp>`
- Check DB: if notification with same key exists, skip
- Prevents 2 notifications for "proposal signed" if webhook retried

**3. Recipient removed from workspace before notification dispatched:**
- Check membership at dispatch time
- If not member: skip (don't send "deal slipping" to ex-member)

**4. Notification spam (e.g., 100 deals slipping at once):**
- Deduplicate by entity ID + time window (e.g., 1 hour)
- Aggregate: "12 deals need attention" instead of 12 separate notifications
- Cap real-time per category at 10/hour; rest enqueue for digest

**5. Unsubscribe token replay:**
- Tokens are signed (HMAC) with expiry (30 days)
- After unsubscribe, token cannot be reused
- User can re-subscribe via Settings UI

**6. Timezone changes:**
- User changes timezone → digest schedule recalculates
- Already-queued digests sent at original time

**7. Workspace deletion:**
- All notifications for that workspace deleted
- Preferences deleted

## Testing Steps

### Happy Path: New Email Notification
1. Send test email to prospect address (with deal in pipeline)
2. Within 30 seconds:
   - ✅ WebSocket fires → bell icon shows +1 badge
   - ✅ Toast appears (if user active)
   - ✅ Email arrives in user's inbox (subject: "Sarah replied...")
3. Click notification → navigates to inbox → email open → notification marked read
4. ✅ Badge count decrements

### Happy Path: Daily Digest
1. User set `deal_slipping` email frequency to "digest"
2. Multiple slipping notifications occur during day
3. At 8 AM next day:
   - ✅ Single digest email arrives summarizing all slipping deals
   - ✅ Email contains links to each deal
4. Digest queue cleared

### Edge: Quiet Hours
1. User set quiet hours: 10 PM - 7 AM
2. At 11 PM, prospect sends email
3. ✅ Notification created in DB (visible in center)
4. ✅ No toast, no sound
5. ✅ Email enqueued, sent at 7:01 AM next day

### Edge: Unsubscribe
1. Email arrives with unsubscribe link
2. Click link
3. ✅ Page: "You've been unsubscribed from Sales Activity emails. [Re-subscribe]"
4. Preferences updated in DB
5. Next sales activity event: no email (in-app still works)

### Edge: Spam Prevention
1. Trigger 5 proposal-viewed events for same proposal in 10 seconds
2. ✅ Only 1 notification created (deduped by entityId + 1hr window)

### Edge: Critical Notification
1. User toggles off all notifications
2. Billing fails
3. ✅ Email still arrives (cannot disable critical)
4. ✅ In-app notification still appears

## Performance Targets

- **In-app dispatch latency:** <2 seconds (event → WebSocket)
- **Email send latency:** <30 seconds (event → SES delivery)
- **Notification list fetch:** <100ms (DDB query)
- **Mark as read:** <50ms
- **Digest generation:** <5 seconds per user

## Out of Scope (v2+)

- Mobile push notifications (iOS/Android apps) — v3+ (PWA only in v1)
- SMS notifications — v2 (Twilio integration)
- Slack notifications back to user's Slack — v1.5
- Notification grouping in center (e.g., "5 emails from Sarah") — v2
- Snooze notifications (notify me tomorrow) — v2
- Notification action buttons (reply/dismiss inline) — v2
- Per-deal notification preferences (mute this deal) — v2
- Notification analytics (open/click rates) — v3+

## Notes

- **WebSocket connection management:** see feature 27 for architecture
- **Email rendering:** use MJML or react-email for cross-client compatibility
- **Avoid notification fatigue:** aggressive deduplication is critical
- **Sound:** disabled by default, user opt-in (can be annoying)
- **Toast positioning:** top-right, dismiss after 5 seconds
- **Test cross-client:** Gmail, Outlook, Apple Mail, mobile clients
- **SES bounce/complaint handling:** webhook updates user's email status
- **Reuse Opsler:** SES email patterns, in-app notification UI components
