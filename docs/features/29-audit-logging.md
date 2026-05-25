# Feature 29: Audit Logging

## Overview

Comprehensive audit trail of sensitive actions across the workspace: who did what, when, from where. Critical for security investigations, compliance (SOC 2 readiness), and trust with team-tier customers. v1 captures key events; full UI for browsing logs available to Owners on Team tier.

## Goals

- **Primary:** Capture every sensitive action with sufficient detail for forensics
- **Secondary:** Make logs queryable by Owner via UI
- **Tertiary:** Foundation for SOC 2 compliance (v3+ goal)

## User Stories

**As an Owner:**
- I want to see who removed Sarah from the workspace (and when)
- I want to investigate suspicious activity (login from unknown IP)
- I want to know who exported the contacts list
- I want to verify my team isn't deleting deals to hide poor performance
- I want to download audit logs for compliance review

**As a security-conscious user:**
- I want to see all logins to my account (own audit log)
- I want to see when integrations were connected/disconnected
- I want alerts when sensitive actions happen (e.g., billing change)

## Events to Log

### Authentication & Account
- `auth.login` (success): userId, IP, userAgent, location
- `auth.login_failed`: email, IP, userAgent, reason
- `auth.logout`: userId
- `auth.password_changed`: userId
- `auth.password_reset_requested`: userId, email
- `auth.password_reset_completed`: userId
- `auth.session_revoked`: userId, sessionId
- `auth.2fa_enabled` (v1.5): userId
- `auth.2fa_disabled` (v1.5): userId

### Workspace & Team
- `workspace.created`: ownerId, workspaceName
- `workspace.deleted`: ownerId, workspaceName
- `workspace.settings_updated`: userId, fieldsChanged
- `member.invited`: invitedBy, email, role
- `member.invite_resent`: userId, inviteId
- `member.invite_cancelled`: userId, inviteId
- `member.joined`: userId, role, invitedBy
- `member.removed`: removedBy, removedUserId, reassignedTo
- `member.role_changed`: changedBy, targetUserId, oldRole, newRole
- `member.left`: userId

### Deals & Pipeline
- `deal.created`: userId, dealId, source (manual / auto / import)
- `deal.updated`: userId, dealId, fieldsChanged
- `deal.stage_changed`: userId, dealId, oldStage, newStage
- `deal.deleted`: userId, dealId, dealName, value (snapshot)
- `deal.merged`: userId, primaryDealId, mergedDealIds
- `deal.exported`: userId, dealIds, format
- `stage.created`: userId, stageName
- `stage.deleted`: userId, stageName, dealsAffected

### Contacts
- `contact.created`: userId, contactId, source
- `contact.updated`: userId, contactId, fieldsChanged
- `contact.deleted`: userId, contactId, contactName
- `contact.imported`: userId, count, source (csv, integration)
- `contact.exported`: userId, count, format
- `contact.merged`: userId, primaryContactId, mergedIds

### Proposals
- `proposal.created`: userId, proposalId, source (template / AI)
- `proposal.updated`: userId, proposalId, fieldsChanged
- `proposal.sent`: userId, proposalId, recipientEmail, shareUrl
- `proposal.viewed` (by prospect): proposalId, viewerEmail, viewerIp
- `proposal.signed` (by prospect): proposalId, signerEmail, signerIp
- `proposal.deleted`: userId, proposalId
- `proposal.duplicated`: userId, sourceProposalId, newProposalId

### Integrations
- `integration.connected`: userId, type (gmail, calendar, slack, chrome)
- `integration.disconnected`: userId, type, reason (user / expired / error)
- `integration.reauth_required`: userId, type
- `integration.synced`: userId, type, itemsCount (e.g., emails fetched)

### AI Usage
- `ai.proposal_generated`: userId, proposalId, model, tokens, cost
- `ai.draft_generated`: userId, dealId, model, tokens, cost
- `ai.brief_generated`: userId, briefId, model, tokens, cost
- `ai.voice_transcribed`: userId, memoId, durationSeconds, cost
- `ai.quota_exceeded`: userId, feature

### Billing
- `billing.subscription_created`: userId, tier, amount
- `billing.tier_changed`: userId, oldTier, newTier
- `billing.cancelled`: userId, reason
- `billing.reactivated`: userId
- `billing.payment_method_updated`: userId, last4
- `billing.invoice_paid`: invoiceId, amount
- `billing.invoice_failed`: invoiceId, amount, reason
- `billing.seat_added`: userId, count, cost
- `billing.seat_removed`: userId, count, credit

### Sensitive Reads (v2+)
- `sensitive.export`: userId, entity, count
- `sensitive.bulk_view`: userId, entity (e.g., viewed 1000 contacts)

## Detailed Behavior

### Audit Log Capture

**Synchronous logging** (in same request):
- For critical security events (login, password change, member removal)
- Failure to log: alert, but don't block action

**Asynchronous logging** (fire-and-forget):
- For high-volume events (deal updates, AI usage)
- Publish to EventBridge → AuditLogger Lambda → DynamoDB

**Common fields (every log entry):**
- `auditLogId`: UUID
- `workspaceId`: scope of log (null for cross-workspace events)
- `userId`: actor (null for system events, "external" for prospects)
- `eventType`: dotted notation (e.g., `deal.stage_changed`)
- `entityType`: deal | contact | proposal | member | etc.
- `entityId`: target resource
- `timestamp`: ISO 8601
- `ipAddress`: source IP (X-Forwarded-For)
- `userAgent`: browser/device info
- `sessionId`: JWT jti (for correlation)
- `metadata`: event-specific JSON (fieldsChanged, snapshot, etc.)

### Audit Log UI (Team tier only)

**Settings → Audit Log page:**
- Filters: date range, user, event type, entity
- Table:
  - Timestamp
  - User
  - Action (human-readable: "Sarah moved Acme Deal from Discovery to Proposal")
  - IP / Device
- Export to CSV
- Pagination (50 per page)

**v1 = list view only; v1.5+ adds:**
- Detail drawer per row (full metadata)
- Replay context (link to entity if still exists)
- Search by entity ID

### Per-User Audit (own activity)

**Settings → Security page (all tiers):**
- "Recent Activity" section
- Last 30 days of own auth events:
  - Logins (with location/device)
  - Sessions active
  - Integration connections
- "Revoke session" button for active sessions

### Real-Time Alerts (v1.5+)

**Owners can subscribe to alerts:**
- Member removed
- Bulk delete (>10 entities)
- Login from new country
- Billing change
- Integration disconnected

**v1 = no alerts;** events still logged, queryable via UI.

### Data Retention

| Tier | Audit Log Retention |
|------|---------------------|
| Free | 7 days |
| Solo | 30 days |
| Pro | 90 days |
| Team | 1 year |

**Why retention varies:** Cost (DDB storage) + SOC 2 standard is 1 year minimum.

**Post-retention:**
- DynamoDB TTL auto-deletes
- Archive to S3 (v2+) for compliance customers

### Privacy & PII

**Logs are PII-sensitive:**
- Encrypted at rest (DDB encryption + KMS)
- Access restricted to Owner role
- No logs returned via public APIs
- Right to deletion: when user deletes account, their logs are anonymized (userId → "deleted_user_<hash>"), kept for audit purposes for retention period

## Acceptance Criteria

### Capture
- [ ] All listed event types logged correctly
- [ ] Logs include all common fields (auditLogId, userId, IP, etc.)
- [ ] Critical events logged synchronously (block action if logging fails)
- [ ] High-volume events logged asynchronously (don't block UX)
- [ ] Async log delivery: <5 seconds from event
- [ ] No PII leak in event types (use IDs, not names)

### Storage
- [ ] DDB table with appropriate indexes for query patterns
- [ ] Encryption at rest enabled
- [ ] TTL set based on workspace tier
- [ ] Retention matches tier limits

### UI (Team Tier)
- [ ] Settings → Audit Log page accessible to Owners only
- [ ] Filter by date range works
- [ ] Filter by user works
- [ ] Filter by event type works
- [ ] Human-readable action descriptions (not raw JSON)
- [ ] Export to CSV works
- [ ] Pagination (50 per page)
- [ ] Free/Solo/Pro tiers: "Upgrade to Team to access audit logs"

### Per-User Audit
- [ ] Settings → Security shows own auth events
- [ ] Last 30 days visible
- [ ] Login location displayed (city/country)
- [ ] Active sessions listed
- [ ] Revoke session works

### Edge Cases
- [ ] Deleted entities: log still references entityId (link broken but log preserved)
- [ ] Deleted users: logs anonymized (userId → hash)
- [ ] System events (cron jobs): userId = "system"
- [ ] Public actions (proposal viewed): no userId, viewerEmail field
- [ ] High write throughput: no rate limiting on logging

## API Contracts

### GET /api/audit-logs
List audit logs (Owner only on Team tier)
```json
Query params:
- workspaceId: string (required)
- startDate: ISO 8601
- endDate: ISO 8601
- userId: string (filter by actor)
- eventType: string (e.g., "deal.deleted")
- entityType: string
- entityId: string
- limit: number (default 50, max 200)
- cursor: string

Response 200:
{
  "logs": [
    {
      "auditLogId": "log_abc123",
      "workspaceId": "ws_xyz",
      "userId": "usr_123",
      "userName": "John Doe",
      "userEmail": "john@acme.com",
      "eventType": "deal.deleted",
      "entityType": "deal",
      "entityId": "deal_456",
      "timestamp": "2026-05-24T11:30:00Z",
      "ipAddress": "203.0.113.5",
      "userAgent": "Mozilla/5.0...",
      "location": "San Francisco, US",
      "humanDescription": "John Doe deleted deal 'Acme Corp Q2' ($25,000)",
      "metadata": {
        "dealName": "Acme Corp Q2",
        "dealValue": 25000,
        "stage": "Proposal"
      }
    }
  ],
  "nextCursor": "...",
  "totalCount": 1247
}

Response 403: (insufficient tier)
{
  "error": "FEATURE_NOT_AVAILABLE",
  "message": "Audit logs require Team tier"
}
```

### GET /api/audit-logs/export
Export audit logs as CSV
```json
Query params: same as list

Response 200:
Content-Type: text/csv
Content-Disposition: attachment; filename="audit-logs-2026-05-24.csv"

[CSV content]
```

### GET /api/users/me/activity
Get own activity log
```json
Query params:
- days: number (default 30)

Response 200:
{
  "logs": [
    {
      "eventType": "auth.login",
      "timestamp": "2026-05-24T08:00:00Z",
      "ipAddress": "203.0.113.5",
      "location": "San Francisco, US",
      "userAgent": "Chrome on Mac",
      "humanDescription": "Signed in from San Francisco, US"
    }
  ],
  "activeSessions": [
    {
      "sessionId": "sess_abc",
      "createdAt": "2026-05-24T08:00:00Z",
      "lastUsedAt": "2026-05-24T11:30:00Z",
      "device": "Chrome on Mac",
      "location": "San Francisco, US",
      "current": true
    }
  ]
}
```

### POST /api/users/me/sessions/:sessionId/revoke
Revoke a session
```json
Response 200:
{
  "revokedSessionId": "sess_abc"
}
```

## Data Model (DynamoDB Single-Table)

**Audit Log Entry:**
- PK: `WS#<workspaceId>#AUDIT`
- SK: `<reverse-timestamp>#<auditLogId>` (newest first)
- Attributes: `userId`, `userEmail`, `eventType`, `entityType`, `entityId`, `ipAddress`, `userAgent`, `location`, `sessionId`, `metadata` (JSON), `timestamp`
- TTL: based on tier (7d / 30d / 90d / 365d)
- GSI7: PK `WS#<workspaceId>`, SK `AUDIT_USER#<userId>#<timestamp>` (filter by user)
- GSI8: PK `WS#<workspaceId>`, SK `AUDIT_TYPE#<eventType>#<timestamp>` (filter by event)
- GSI9: PK `WS#<workspaceId>`, SK `AUDIT_ENTITY#<entityType>#<entityId>#<timestamp>` (entity history)

**User Activity Log (own audit, separate from workspace audit):**
- PK: `USER#<userId>#ACTIVITY`
- SK: `<reverse-timestamp>`
- Attributes: same as audit log
- TTL: 90 days

## Logger Implementation

```typescript
// utils/audit.ts
import { PutItemCommand } from '@aws-sdk/client-dynamodb';
import { EventBridge } from '@aws-sdk/client-eventbridge';

export async function auditLog(event: AuditEvent, options: { sync?: boolean } = {}) {
  const entry = {
    auditLogId: uuid(),
    workspaceId: event.workspaceId,
    userId: event.userId,
    eventType: event.type,
    entityType: event.entityType,
    entityId: event.entityId,
    timestamp: new Date().toISOString(),
    ipAddress: event.ipAddress,
    userAgent: event.userAgent,
    sessionId: event.sessionId,
    metadata: event.metadata
  };
  
  if (options.sync || isCriticalEvent(event.type)) {
    // Synchronous write
    await ddb.send(new PutItemCommand({
      TableName: process.env.MAIN_TABLE,
      Item: marshall({
        PK: `WS#${event.workspaceId}#AUDIT`,
        SK: `${reverseTimestamp()}#${entry.auditLogId}`,
        ...entry
      })
    }));
  } else {
    // Async via EventBridge
    await eventBridge.send(new PutEventsCommand({
      Entries: [{
        Source: 'app.audit',
        DetailType: 'audit.log',
        Detail: JSON.stringify(entry)
      }]
    }));
  }
}

// Usage in handlers:
await auditLog({
  workspaceId,
  userId,
  type: 'deal.deleted',
  entityType: 'deal',
  entityId: dealId,
  ipAddress,
  userAgent,
  sessionId,
  metadata: { dealName: deal.name, dealValue: deal.value }
});
```

## Human-Readable Description Generation

**Map event types to template strings:**

```typescript
const DESCRIPTIONS: Record<string, (log: AuditLog) => string> = {
  'auth.login': (log) => `${log.userName} signed in from ${log.location}`,
  'deal.deleted': (log) => `${log.userName} deleted deal "${log.metadata.dealName}" ($${log.metadata.dealValue})`,
  'member.removed': (log) => `${log.userName} removed ${log.metadata.removedUserName} from workspace`,
  'billing.tier_changed': (log) => `${log.userName} changed plan from ${log.metadata.oldTier} to ${log.metadata.newTier}`,
  // ... full mapping for all event types
};

function describe(log: AuditLog): string {
  return DESCRIPTIONS[log.eventType]?.(log) || `${log.userName} performed ${log.eventType}`;
}
```

## Edge Cases

**1. Logger fails for critical event:**
- Retry 3x with backoff
- If still fails: alert engineering, action proceeds (don't block user)
- Reconciliation job catches missed logs from app metrics

**2. PII in metadata:**
- Don't log full email bodies (just subject + IDs)
- Don't log passwords (never, ever)
- Don't log payment card details (Dodo handles, only last4)

**3. Time skew:**
- Use server-side timestamps (never trust client clock)
- All timestamps in UTC

**4. Workspace deletion:**
- Logs preserved for 30 days post-deletion (compliance)
- Then permanently deleted

**5. GDPR right to deletion:**
- User deletion → logs anonymized: userId → `deleted_user_<sha256(userId)>`
- userName/userEmail nullified
- IP retained (not directly PII in most jurisdictions)
- Metadata preserving entity IDs OK

**6. Bulk operations:**
- Single audit log entry per bulk action (e.g., "Imported 500 contacts")
- Don't create 500 individual log entries

**7. High-volume event types (ai.proposal_generated):**
- Sample at 100% v1 (every event)
- v2: sample at 10% if volume becomes cost concern

## Testing Steps

### Happy Path: Log Critical Action
1. Sign in as Owner
2. Remove member Sarah
3. ✅ Audit log entry created with `member.removed`, includes both userIds
4. Settings → Audit Log shows entry within 5 seconds
5. Human description: "John removed Sarah from workspace"

### Happy Path: Filter Logs
1. Open Audit Log page
2. Filter: User = Sarah, Event type = deal.deleted, Last 7 days
3. ✅ Only matching logs shown

### Happy Path: Export
1. Filter logs by date range
2. Click "Export CSV"
3. ✅ CSV downloaded with proper columns and data

### Edge: Tier Restriction
1. Sign in as Pro tier Owner
2. Navigate to Settings → Audit Log
3. ✅ Page shows "Upgrade to Team to access audit logs" message
4. Click "Upgrade" → goes to billing

### Edge: Async Log
1. Update 100 deals in rapid succession (bulk action)
2. ✅ All 100 events logged within 30 seconds
3. ✅ User-facing actions not slowed down

### Edge: Deleted User Logs
1. Owner audit log shows actions by Sarah
2. Sarah deletes her account
3. ✅ Logs now show "Deleted User" instead of "Sarah"
4. ✅ Logs still queryable by anonymized ID

### Edge: Failed Login
1. Wrong password 3 times
2. ✅ 3 `auth.login_failed` logs created
3. After lockout: `auth.account_locked` event
4. Owner can see suspicious activity in user activity

## Performance Targets

- **Log write (sync):** <50ms p95
- **Log write (async via EventBridge):** <5 seconds end-to-end
- **Log query (paginated):** <300ms p95
- **CSV export (10K logs):** <30 seconds
- **DDB cost:** <$1/month per 100K log entries

## Out of Scope (v2+)

- Real-time alerts on suspicious events — v1.5
- Log archive to S3 for >1 year retention — v2
- SIEM export (Splunk, Datadog integration) — v3+ (enterprise)
- Anomaly detection (ML-based suspicious activity) — v3+
- Compliance reports (SOC 2 evidence generation) — v3+
- Field-level change tracking (diff before/after) — v2 (currently just fieldsChanged list)
- Audit log of audit log access (meta-audit) — v3+
- Webhooks on audit events — v2

## Notes

- **Privacy first:** logs help security, but also create risk; encrypt + restrict access
- **SOC 2 readiness:** logging is core control; investment now pays off later
- **Sampling for cost:** consider if volume becomes issue; v1 = log everything
- **No log in tests:** mock audit logger in unit tests
- **CloudWatch parallel logging:** also log to CloudWatch for engineering observability (subset)
- **IP geolocation:** use MaxMind GeoIP2 or AWS IP geolocation (cache lookups)
- **User-agent parsing:** use `ua-parser-js` for clean device/browser display
- **Reuse Opsler:** activity logging patterns, EventBridge audit handler
