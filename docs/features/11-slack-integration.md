# Feature: Slack Integration

**Category:** Integrations / Multi-channel
**Tier availability:** Solo, Pro, Team (not Free)
**Status:** v1
**Build sprint:** Sprint 4
**Related screens:** Screen 11 (Inbox), 20 (Integrations)
**Dependencies:** Workspace Management, Aggregated Inbox, AWS KMS

---

## Overview

Connect Slack to capture customer DMs and channel messages as sales activities. Many founders sell via Slack Connect channels with prospects. This brings those conversations into the unified pipeline alongside email.

## Goals

- **Business:** Differentiation — no CRM captures Slack natively at this depth
- **User:** Stop screenshotting Slack threads to track in CRM; auto-capture everything
- **Technical:** OAuth + Events API; respect Slack rate limits

## User Stories

- As a founder selling via Slack Connect, I want DMs with prospects auto-captured
- As a user, I want to choose which channels to monitor (not all of them)
- As a user, I want to reply to Slack messages from within my app
- As a privacy-conscious user, I want to know exactly what Slack data is accessed

## Detailed Behavior

### Connection
- OAuth flow with Slack workspace
- Required scopes: `channels:history`, `groups:history`, `im:history`, `mpim:history`, `chat:write`, `users:read`, `users:read.email`
- User selects which channels/DMs to monitor (default: all DMs + Slack Connect channels)
- Bot user installed in workspace (`@Pipeline`)

### Message Ingestion
- Subscribe to Events API (real-time push)
- Events: `message`, `message.channels`, `message.im`, `message.mpim`, `message.changed`, `message.deleted`
- Each new message:
  1. Skip if from bot itself
  2. Skip if from same-workspace coworker (not customer)
  3. Match Slack user email to existing contact OR create
  4. AI classifies: sales-related? (Feature 10 reused)
  5. If sales: create/update deal + activity
  6. Push to inbox via WebSocket

### Sending Messages
- Reply via `chat.postMessage`
- Sent message appears in Slack thread
- Recorded as `slack_sent` activity in our DB

### Channel Selection
- Settings UI lists all channels user has access to
- Toggle per channel: monitor / don't monitor
- DMs default-on, public channels default-off
- Slack Connect channels (external) auto-suggested

## Acceptance Criteria

### Connection
- [ ] OAuth flow completes; bot installed
- [ ] Scopes granted match required set; missing → error with explanation
- [ ] Tokens stored encrypted via KMS
- [ ] Workspace can disconnect anytime; revokes bot access
- [ ] Multiple Slack workspaces supported (one per user)

### Message Ingestion
- [ ] New messages arrive in app within 5s of Slack
- [ ] Messages from bot self filtered out
- [ ] Internal coworker messages skipped (same Slack workspace domain match)
- [ ] AI classification runs only on potentially external/customer messages
- [ ] Edits and deletions reflected (`message.changed`, `message.deleted`)
- [ ] Threading preserved: thread_ts tracked for replies

### Channel Selection
- [ ] Toggle UI: list of channels with monitor on/off
- [ ] Slack Connect channels visually distinguished
- [ ] Changes apply immediately (subscribed channels change in real-time)
- [ ] Hidden channels: no historical sync until enabled

### Reply
- [ ] Reply box appears for Slack activities in deal timeline
- [ ] Send via `chat.postMessage` to correct channel/DM
- [ ] Threading: replies posted in same thread_ts
- [ ] Failures gracefully handled with retry

### Rate Limiting
- [ ] Respect Slack's rate limits (Tier 3: 50+ per minute)
- [ ] Queue + backoff if hit
- [ ] Never block user-initiated reply for >5s

### Tier Gating
- [ ] Free tier: Slack integration card disabled with upgrade prompt

## API Contracts

```
GET /api/auth/slack
Response: 302 → Slack OAuth URL

GET /api/auth/slack/callback?code=&state=
Response: 302 → /settings/integrations

POST /api/integrations/slack/channels
Response: [{ id, name, type: 'im'|'channel'|'mpim', isMonitored, isSlackConnect }]

PATCH /api/integrations/slack/channels/[id]
Request:  { isMonitored: bool }
Response: { success }

DELETE /api/integrations/slack
Response: { success }

POST /api/inbox/conversations/[id]/reply-slack
Request:  { body, threadTs? }
Response: { message }

# Slack Events webhook (incoming)
POST /api/webhooks/slack/events
Body: Slack Event API payload
Signature verification: required (Slack signing secret)
```

## Data Model

```
Integration (Slack)
PK: WORKSPACE#[id]
SK: INTEGRATION#SLACK#[userId]#[slackTeamId]
Attributes:
  - type: 'slack'
  - userId
  - slackTeamId, slackTeamName
  - botAccessTokenEncrypted
  - userAccessTokenEncrypted
  - botUserId
  - scopes (granted)
  - connectedAt
  - status: 'connected' | 'error' | 'disconnected'

SlackChannel
PK: WORKSPACE#[id]
SK: SLACK_CHANNEL#[channelId]
Attributes:
  - channelId
  - integrationId
  - name
  - type: 'im' | 'channel' | 'mpim'
  - isSlackConnect (bool)
  - isMonitored (bool)
  - lastMessageAt

SlackMessage
PK: WORKSPACE#[id]
SK: SLACK_MSG#[ts]
Attributes:
  - ts (Slack message timestamp, primary key in Slack)
  - threadTs (null if top-level)
  - channelId, userId (slack user)
  - text, attachments, files
  - activityId (link to Activity record if created)
TTL: 90 days (raw cache; activities persist)
```

## Edge Cases

- **Slack workspace deletes channel:** monitored channel disappears; integration continues for others
- **User leaves Slack workspace:** integration errors; banner prompts reconnect or remove
- **Same person on Slack + email:** match by email (Slack user email = email contact); merge to single contact
- **Slack message edited after we ingested:** update existing activity; log edit metadata
- **Slack message deleted:** mark activity as `deleted`, don't delete (preserve audit)
- **Bot kicked from channel:** stop receiving events for that channel; log integration warning
- **Slack rate limit hit during burst:** queue messages locally, replay when window resets
- **File attachment in Slack message:** store reference (not file); link to Slack-hosted URL

## Testing Steps

### Test 1: OAuth Connect
1. Click "Connect Slack" in settings
2. Slack OAuth flow → grant permissions
3. Verify: integration record created with encrypted tokens
4. Verify: bot user joined workspace
5. Verify: channels list populated

### Test 2: DM Ingestion
1. Connect Slack
2. Receive DM from external customer
3. Verify: message appears in app inbox within 5s
4. Verify: AI classified as sales (if appropriate)
5. Verify: deal/contact created/updated

### Test 3: Channel Selection
1. Toggle monitoring OFF for a busy channel
2. Send message in that channel
3. Verify: NOT ingested
4. Toggle back ON
5. Verify: new messages now ingested

### Test 4: Reply
1. View Slack message in deal timeline
2. Click Reply, type message, send
3. Verify: appears in Slack thread
4. Verify: new `slack_sent` activity logged

### Test 5: Internal Filtering
1. Coworker (same Slack workspace, same domain) sends DM
2. Verify: NOT classified as sales, NOT added to inbox/pipeline

### Test 6: Disconnect Cleanup
1. Disconnect Slack
2. Verify: bot removed from workspace
3. Verify: tokens deleted
4. Verify: no further events ingested

## Performance Targets

- Message ingestion latency: <5s (Slack push → app inbox)
- Reply send: <2s
- Channel list load: <1s

## Out of Scope (v2+)

- Slack slash commands (e.g., `/pipeline add deal`) — v2
- Reactions/emojis tracked as engagement signals — v2
- Slack Huddles/calls capture — v2
- Reply with rich formatting (markdown/blocks) — v2
- @mention bot to trigger AI actions — v2
- Notifications back into Slack (e.g., "Deal won") — v2

## Notes

- **Slack OAuth scopes are sensitive:** be transparent in marketing copy about what's read
- **Slack Connect is the killer use case:** many B2B founders sell via shared channels
- **Bot user UX:** install with clear name ("Pipeline by [Brand]") so customers see it's a real product
- **Rate limits:** Slack Tier 3 is 50+/min — usually sufficient; bursting needs queue
- **Signing secret verification:** all incoming webhook payloads must verify signature
- **Reuse Opsler:** OAuth pattern, encrypted token storage
