# Screen 20: Settings — Integrations

**Route:** `/settings/integrations`
**Auth required:** Yes
**Reference in app-structure.md:** Section 3.15
**Type:** App (settings)

## Purpose

Connect, configure, and manage all third-party integrations. Status visibility and reconnection flow when auth expires.

## Layout

```
┌────────────────┬──────────────────────────────────────┐
│ Settings Nav   │ INTEGRATIONS                         │
│ ○ Profile      │                                      │
│ ○ Workspace    │ [Google Calendar Card]               │
│ ○ Team         │ [Gmail (IMAP) Card]                  │
│ ● Integrations │ [Gmail (OAuth) Card]                 │
│ ○ Billing      │ [Slack Card]                         │
│                │ [Chrome Extension Card]              │
│                │ [Other providers — IMAP] (V2)        │
└────────────────┴──────────────────────────────────────┘
```

## Sections

### Section 1: Integration Cards (Grid)

Each integration as a card. Cards stacked vertically (or 2-col grid on wide screens).

**Each card has common structure:**

```
┌────────────────────────────────────────────┐
│ [Logo] Integration Name           [Status] │
│ Description / what this does               │
│ ─────────────────────────────────          │
│ Connected as: foo@bar.com                  │
│ Last sync: 2 minutes ago                   │
│ ─────────────────────────────────          │
│ [Configure] [Disconnect] / [Connect]       │
└────────────────────────────────────────────┘
```

**Status badge variants:**
- ✓ Connected (green)
- ⚠ Connection error (amber, with reason)
- ✗ Disconnected (gray)
- 🔄 Connecting / Reconnecting (blue, animated)

---

### Section 2: Gmail (App Password / IMAP) Card

**Primary email integration. Most users should use this.**

**Components when disconnected:**
- Heading: "Gmail (App Password)"
- Sub: "Recommended. Works for everyone, no verification limits."
- "Connect" button → opens connection modal

**Connection modal:**
- Step 1: Enable 2FA reminder + link to Google's page
- Step 2: Generate App Password — link to apppasswords.google.com
- Step 3: Form:
  - Gmail address input
  - 16-character app password input
  - "Test Connection" button
- Step 4: Test result + "Save & Connect" button on success

**Components when connected:**
- Heading: "Gmail (App Password)"
- Connected as: "founder@startup.com"
- Last sync: relative timestamp
- Polling interval: "Checking every 60 seconds"
- Stats: "342 emails synced in last 7 days"
- Actions:
  - **Sync now** — manual sync trigger
  - **View sync log** — recent sync events (errors, counts)
  - **Configure** — settings (see below)
  - **Disconnect** — destructive, requires confirm

**Configure modal:**
- Sync frequency: 30s / 1min (default) / 5min / 15min
- Sync lookback: "Initial sync covers last [30 / 60 / 90 / 180] days"
- Filter rules (V2): include/exclude specific senders or domains
- Sender alias: which "From" address to use when replying

**Error states:**
- "Auth failed — your App Password may have been revoked. [Reconnect]"
- "Couldn't reach Gmail servers. [Retry]"
- Auto-detected and shown on cards

**API:**
- `POST /api/integrations/gmail-imap/test` — test connection
- `POST /api/integrations/gmail-imap/connect` — save (encrypted credentials)
- `DELETE /api/integrations/gmail-imap` — disconnect
- `POST /api/integrations/gmail-imap/sync-now` — trigger sync
- `GET /api/integrations/gmail-imap/log` — recent sync events
- `PATCH /api/integrations/gmail-imap/config`

**Security:**
- App passwords encrypted via AWS KMS before storing in DynamoDB
- Never returned to client after save
- Audit log for connect, disconnect, sync events

---

### Section 3: Gmail (OAuth) Card

**Alternative auth path. Cleaner but limited to 100 users pre-verification.**

**Components when disconnected:**
- Heading: "Gmail (OAuth)"
- Sub: "Faster setup. Limited to 100 users until Google verification."
- Warning indicator: "⚠ Capacity: 73/100 users connected"
- "Connect" button → standard Google OAuth flow

**OAuth flow:**
- Click "Connect" → redirect to Google
- Pre-flow modal: "You'll see a warning about an unverified app — click 'Advanced' then 'Continue'. This is normal during pre-launch."
- Returns with tokens
- Saves and shows connected state

**Components when connected:**
- Same as IMAP card structure
- Stats and configure same
- Sync uses push notifications (Gmail Push API) instead of polling — more efficient

**Hidden when:** 100-user cap reached AND user not already connected. Show as "Coming soon — at capacity"

**API:**
- `GET /api/integrations/gmail-oauth/start` — initiates OAuth
- `GET /api/integrations/gmail-oauth/callback` — handles response
- `DELETE /api/integrations/gmail-oauth`
- `POST /api/integrations/gmail-oauth/refresh` — token refresh (background)

---

### Section 4: Google Calendar Card

**Components when disconnected:**
- Heading: "Google Calendar"
- Sub: "Auto-detect sales meetings and link to deals."
- "Connect" button → Google OAuth (calendar scope only — non-sensitive, no verification warning)

**OAuth flow:**
- Click → Google OAuth with `https://www.googleapis.com/auth/calendar.readonly` scope
- Returns and saves

**Components when connected:**
- Connected as: email
- Last sync: timestamp
- Calendars syncing: list of calendars (primary + others, with toggle to disable specific ones)
- Stats: "Synced 14 events in last 7 days"
- Actions: Configure, Disconnect, Sync now

**Configure modal:**
- Which calendars to sync (checkbox list)
- Sync lookback: "Sync events from last [30/60/90] days"
- Sync ahead: "Sync events up to [30/60/90] days ahead"
- Auto-link to deals (toggle): AI detects if event relates to a deal

**API:**
- `GET /api/integrations/calendar/start`
- `GET /api/integrations/calendar/callback`
- `DELETE /api/integrations/calendar`
- `GET /api/integrations/calendar/calendars` — list user's calendars
- `PATCH /api/integrations/calendar/config`

---

### Section 5: Slack Card

**Components when disconnected:**
- Heading: "Slack"
- Sub: "Capture DMs and channel mentions as sales activity."
- "Connect Slack" button → Slack OAuth

**OAuth flow:**
- Click → redirects to Slack OAuth (scopes: im:history, channels:history, chat:write, users:read)
- Workspace selection (if user in multiple Slack workspaces)
- Returns and saves

**Components when connected:**
- Connected to workspace: "Acme Studios Slack"
- Channels being monitored: count + "Configure"
- Stats: messages captured in last 7 days
- Actions: Configure, Disconnect, Sync now

**Configure modal:**
- Channels list with toggles: which channels to monitor
- DMs: include all DMs (toggle)
- Mention filter: "Only capture messages mentioning sales keywords" (V2)

**API:**
- `GET /api/integrations/slack/start`
- `GET /api/integrations/slack/callback`
- `DELETE /api/integrations/slack`
- `GET /api/integrations/slack/channels`
- `PATCH /api/integrations/slack/config`
- Webhook endpoint: `POST /api/webhooks/slack` — receives events

---

### Section 6: Chrome Extension Card

**Components when not installed:**
- Heading: "Chrome Extension"
- Sub: "Capture X and LinkedIn DMs into your pipeline."
- "Install Extension" button → opens Chrome Web Store page

**Components when installed:**
- Status: "Installed v1.0.2"
- Last seen active: timestamp
- Stats: X DMs / LinkedIn DMs captured in last 7 days
- Configure button → opens extension settings (in-browser)
- "Uninstall instructions" link

**Behavior:**
- Extension reports back to API on install + heartbeat
- Detects whether user is logged into X / LinkedIn
- Capture happens in-extension, sends to API as activity events

**API:**
- `POST /api/extension/heartbeat` — called by extension every 5 min
- `POST /api/extension/capture` — sends captured DMs

---

### Section 7: Other Providers (IMAP, V1.5)

**Components:**
- Heading: "Other Email Providers"
- Sub: "Outlook, iCloud, Fastmail, or any IMAP provider"
- Provider buttons or "Generic IMAP" button → opens connection modal

**Connection modal:**
- Provider dropdown (auto-fills IMAP/SMTP settings for common providers)
- Custom IMAP/SMTP server fields if "Custom"
- Email + password (or app password)
- Test connection
- Save

**API:**
- `POST /api/integrations/imap/test`
- `POST /api/integrations/imap/connect`

---

### Section 8: Webhooks (V2)

For users who want to push events out:
- Webhook URL config
- Event subscriptions: deal.created, proposal.viewed, etc.
- Secret for signature verification

---

### Section 9: API Access (V2)

For developers:
- Generate API keys
- View usage / rate limits
- Documentation link

---

## Integration State Management

Each integration has a state machine on the backend:

```
NOT_CONNECTED → CONNECTING → CONNECTED → ERROR → RECONNECTING → CONNECTED
                                      ↓
                                 DISCONNECTED
```

UI reflects backend state in real-time via WebSocket.

## Real-time Updates

- WebSocket subscription to integration status changes
- New sync events stream into "Last sync" indicator
- Token expiry / refresh failures pushed to UI immediately
- Reconnection prompt appears on auth failure

## Error Recovery

Auth failures:
- IMAP: app password revoked → "Reconnect" button shown
- OAuth: token expired beyond refresh → "Reconnect" button
- Slack: scope changes or workspace removed → "Reconnect"
- Auto-attempt refresh in background before showing error
- Email notification to user on integration error

## Permissions

- Owner: full control of all integrations
- Member: can connect own Gmail/Calendar (per-user integration)
- Workspace-level integrations (Slack): Owner only

## Empty / Loading / Error States

- Initial load: card skeletons
- Per-integration error: error banner inside card with retry
- Connection failure: clear error in modal with troubleshooting tips

## API Endpoints Summary

See individual sections above. Pattern:
- `GET /api/integrations` — list all + status
- `GET/POST/DELETE/PATCH /api/integrations/[type]/[action]`
- `WS /api/ws/integrations` — real-time status updates

## State Management

- Integration list cached, invalidated on status change
- WebSocket for real-time sync events
- Modal states for connection flows

## Mobile / PWA Adaptations

- Cards full-width
- App password setup: warning that desktop is easier (Google's setup pages are awkward on mobile)
- OAuth flows: standard mobile browser redirect

## Security

- All credentials encrypted at rest (AWS KMS)
- OAuth tokens stored with rotating refresh
- App passwords never exposed in API responses after save
- Audit log: connect, disconnect, sync errors, manual sync triggers
- HTTPS for all integration callbacks

## Notes

- Integration health affects pipeline freshness — surface errors prominently
- "Resync from scratch" button (V1.5) for users who connected late
- Per-integration onboarding tooltips for first-time users
- Show preview of what's being synced (sample emails/events) post-connection
- Some integrations are personal (each user connects own Gmail), some are workspace-level (Slack workspace shared)
- Clear separation between "your" integrations vs "workspace" integrations in UI
- Plan for: HubSpot CRM import (V2), Salesforce sync (V3+), Notion sync (V2)
