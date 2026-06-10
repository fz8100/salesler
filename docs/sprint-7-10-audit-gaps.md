# Sprint 7–10 Compliance Audit Report

**Audit Date:** 2026-06-09
**Scope:** Sprints 7, 8, 9, 10 — verified against source code, PLAN.md, and feature specification documents
**Total Findings:** 63

---

## Summary by Priority

| Priority | Count | Description |
|----------|-------|-------------|
| P0 | 3 | Critical — broken functionality or security risk |
| P1 | 34 | High — missing spec-required feature or integration |
| P2 | 24 | Medium — field mismatch, missing UI element, or polish |
| P3 | 2 | Low — known tech debt with documented TODO |

**Breakdown by sprint:**

| Sprint | Findings | P0 | P1 | P2 | P3 |
|--------|----------|----|----|----|----|
| Sprint 7 — Deals & Pipeline | 20 | 0 | 15 | 5 | 0 |
| Sprint 8 — Gmail Integration | 8 | 2 | 3 | 3 | 0 |
| Sprint 9 — Aggregated Inbox | 20 | 0 | 10 | 9 | 1 |
| Sprint 10 — Real-time WebSocket | 15 | 1 | 6 | 8 | 0 |

---

## Sprint 7 — Deals & Pipeline

**Spec References:** `docs/features/07-pipeline-views.md`, `docs/features/08-deal-detail-timeline.md`, `docs/features/09-custom-pipeline-stages.md`

### Backend Gaps

#### S7.01 — Missing `snoozedUntil` field in DealRecord (P1)

**Spec requirement:** Deal snooze functionality with `snoozedUntil` timestamp field.
**Actual state:** `DealRecord` type in `backend/src/features/deals/deal.types.ts` does not include `snoozedUntil`. No snooze-related fields exist in the deal data model.
**Impact:** Snooze feature cannot function without the underlying data field.
**Fix:** Add `snoozedUntil?: string` to `DealRecord` type and repository write paths.

#### S7.02 — Missing `notesEditedBy` field (P1)

**Spec requirement:** Track who last edited a deal note (`notesEditedBy` field).
**Actual state:** Deal notes have no `editedBy` or `notesEditedBy` tracking. Notes are stored but authorship of edits is not recorded.
**Impact:** Cannot display "edited by" attribution on notes.
**Fix:** Add `editedBy` field to note update operations.

#### S7.03 — Missing POST /deals/:id/snooze endpoint (P1)

**Spec requirement:** `POST /deals/:id/snooze` with `{ until: ISO8601 }` body to snooze a deal.
**Actual state:** No snooze route exists in `backend/src/lambdas/api/routes/deal.routes.ts`. No snooze handler in `deal.controller.ts`. No snooze method in `deal.service.ts`.
**Impact:** Snooze functionality entirely unavailable.
**Fix:** Add route, controller handler, and service method. Set `snoozedUntil` on the deal record.

#### S7.04 — Missing duplicate deal functionality (P1)

**Spec requirement:** `POST /deals/:id/duplicate` to clone a deal with a new ID.
**Actual state:** No duplicate route, controller, or service method exists.
**Impact:** Users cannot duplicate deals.
**Fix:** Add endpoint that reads existing deal, generates new ID, strips unique fields, and creates a copy.

#### S7.05 — Missing POST /deals/bulk-update endpoint (P1)

**Spec requirement:** `POST /deals/bulk-update` with `{ dealIds: string[], updates: Partial<Deal> }`.
**Actual state:** No bulk update route or handler exists.
**Impact:** Cannot bulk-update deal stage, owner, or tags.
**Fix:** Add route, controller, and service method with batch DynamoDB writes.

#### S7.06 — Missing POST /deals/bulk-delete endpoint (P1)

**Spec requirement:** `POST /deals/bulk-delete` with `{ dealIds: string[] }` for soft-delete.
**Actual state:** No bulk delete route or handler exists.
**Impact:** Cannot bulk-delete deals from list/table views.
**Fix:** Add route, controller, and service method. Use soft-delete (`deletedAt` timestamp).

#### S7.07 — Missing GET /deals/export CSV endpoint (P1)

**Spec requirement:** `GET /deals/export?format=csv` to export filtered deals as CSV download.
**Actual state:** No export route or handler exists.
**Impact:** No data export capability for deals.
**Fix:** Add endpoint that queries deals with current filters and streams CSV response.

#### S7.08 — Missing POST /workspace/stages/reset endpoint (P2)

**Spec requirement:** Reset pipeline stages to system defaults.
**Actual state:** No reset endpoint exists in workspace or pipeline routes.
**Impact:** Users cannot revert stage customizations.
**Fix:** Add endpoint that overwrites workspace stages with default stage configuration.

#### S7.09 — Activity field mismatch: backend `description` vs frontend `body` (P1)

**Spec requirement:** Activity items display descriptive text.
**Actual state:** Backend stores activity text in `description` field. Frontend reads `body` field. Activities render with blank text.
**Impact:** All activity timeline items appear empty — significant UX bug.
**Fix:** Align field names. Either rename backend field to `body` or update frontend to read `description`.

### Frontend Gaps

#### S7.10 — Missing Table view (P1)

**Spec requirement:** Three pipeline views: Kanban, List, and Table (spreadsheet-style with sortable columns, inline editing).
**Actual state:** Only Kanban (`KanbanBoard.tsx`) and List views exist. No Table view component.
**Impact:** One of three core view modes is missing.
**Fix:** Create `TableView.tsx` with sortable columns, inline cell editing, and checkbox selection.

#### S7.11 — Missing advanced filters UI (P1)

**Spec requirement:** Multi-select stage filter, owner filter, value range slider, tag filter, date range filter.
**Actual state:** Basic search input exists. No multi-select dropdowns, range sliders, or tag filters.
**Impact:** Users cannot filter pipeline by stage, owner, value range, or tags.
**Fix:** Build filter bar component with multi-select dropdowns (stage, owner, tags), value range inputs, and date range picker.

#### S7.12 — Missing bulk select & actions toolbar (P1)

**Spec requirement:** Checkbox selection on list/table rows with floating action toolbar (move stage, assign owner, delete, export).
**Actual state:** No selection checkboxes or bulk action toolbar exists.
**Impact:** Cannot perform bulk operations on deals from the UI.
**Fix:** Add selection state management, checkbox column, and floating toolbar with bulk action buttons.

#### S7.13 — Missing snooze UI (P1)

**Spec requirement:** Snooze button on deal card/detail with date picker dialog. Snoozed deals show indicator badge.
**Actual state:** No snooze button, date picker dialog, or snoozed state indicator.
**Impact:** Snooze feature has no UI entry point.
**Fix:** Add snooze button to deal actions, date picker dialog, and visual indicator for snoozed deals.

#### S7.14 — Missing inline editing in Table view (P2)

**Spec requirement:** Click-to-edit cells in Table view for deal name, value, stage, owner.
**Actual state:** Table view itself does not exist (see S7.10), so inline editing is also absent.
**Impact:** Blocked by S7.10.
**Fix:** Implement as part of Table view (S7.10).

#### S7.15 — Deal timeline activity display issue (P1)

**Spec requirement:** Activity timeline shows event descriptions.
**Actual state:** Activities render blank text due to field name mismatch (see S7.09).
**Impact:** Timeline is non-functional visually.
**Fix:** Resolve S7.09 field alignment.

#### S7.16 — Missing pipeline stages management UI in Settings (P2)

**Spec requirement:** Settings page with drag-to-reorder stages, color picker per stage, add/remove stages, and "Reset to Defaults" button.
**Actual state:** No stages management UI exists in settings.
**Impact:** Stage customization is only possible via API (if endpoints existed).
**Fix:** Create Settings > Pipeline Stages page with reorder, color picker, and CRUD UI.

#### S7.17 — Missing CSV export UI (P2)

**Spec requirement:** Export button in pipeline header with format selection and progress indicator.
**Actual state:** No export button or dialog.
**Impact:** No UI entry point for deal export.
**Fix:** Add export button and progress indicator. Wire to S7.07 endpoint.

#### S7.18 — Missing filter state in URL params (P2)

**Spec requirement:** Active filters persisted in URL query params so filtered views are shareable/bookmarkable.
**Actual state:** Filter state is component-local. Navigating away loses filters.
**Impact:** Filters reset on navigation; filtered views cannot be shared.
**Fix:** Sync filter state to URL search params using `useSearchParams`.

#### S7.19 — Activity timeline missing filter chips (P1)

**Spec requirement:** Filter chips above timeline to filter by activity type (notes, emails, stage changes, calls).
**Actual state:** No filter UI on the activity timeline.
**Impact:** Cannot filter activities by type on deal detail page.
**Fix:** Add filter chip bar with toggle buttons per activity type.

#### S7.20 — Missing inline reply on email activities (P1)

**Spec requirement:** Reply directly from an email activity in the deal timeline without navigating to inbox.
**Actual state:** No inline reply composer on email activity items.
**Impact:** Must navigate to inbox to reply; breaks workflow.
**Fix:** Add expandable reply composer on email activity items.

---

## Sprint 8 — Gmail Integration

**Spec References:** `docs/features/04-gmail-integration.md`

#### S8.01 — Disconnect uses POST instead of DELETE (P0)

**Spec requirement:** `DELETE /integrations/gmail/:id` to disconnect an integration.
**Actual state:** Backend route is `POST /integrations/gmail/disconnect`. Does not follow RESTful convention or match spec.
**Impact:** API contract violation. Frontend and backend are aligned (both POST) but both violate the spec.
**Fix:** Change route to `DELETE /integrations/gmail/:id` in routes, controller, and frontend mutation.

#### S8.02 — Missing sync-now, log, and config-update endpoints (P1)

**Spec requirement:**
- `POST /integrations/gmail/:id/sync-now` — trigger immediate sync
- `GET /integrations/gmail/:id/log` — retrieve sync event history
- `PUT /integrations/gmail/:id/config` — update sync configuration

**Actual state:** None of these three endpoints exist.
**Impact:** No manual sync trigger, no sync audit trail viewing, no sync configuration updates.
**Fix:** Add three routes with controller handlers and service methods.

#### S8.03 — Missing integration record fields (P1)

**Spec requirement:** Integration record should include `syncFrequencySeconds`, `lastSyncedUid`, `credentialsKmsKeyId`, `statsLast7Days`.
**Actual state:** These fields are not in the integration record type or stored in DynamoDB.
**Impact:** Cannot configure sync frequency, track last synced UID for incremental sync, or display 7-day stats.
**Fix:** Extend integration record type and repository to include these fields.

#### S8.04 — Missing SyncEvent records and audit log (P1)

**Spec requirement:** Each sync run creates a `SYNC_EVENT#<timestamp>` DynamoDB record with status, email count, duration, and errors.
**Actual state:** No SyncEvent records are written during sync. No audit trail exists.
**Impact:** Cannot troubleshoot sync issues or display sync history.
**Fix:** Add SyncEvent record creation at start and completion of each sync run.

#### S8.05 — Encryption uses local AES key, not AWS KMS (P2)

**Spec requirement:** OAuth credentials encrypted using AWS KMS envelope encryption with `credentialsKmsKeyId` tracking.
**Actual state:** Credentials encrypted using local AES key from `CREDENTIALS_KEY` environment variable.
**Impact:** Less secure than KMS; no key rotation support; no key ID tracking.
**Fix:** Migrate to AWS KMS encryption. Add `credentialsKmsKeyId` to integration record.

#### S8.06 — Frontend field name mismatch (P2)

**Spec requirement:** Display last successful sync timestamp.
**Actual state:** Frontend references `lastSyncAt` field. Backend returns `lastSuccessAt`.
**Impact:** Last sync time displays as undefined/blank.
**Fix:** Align field names between backend response and frontend consumption.

#### S8.07 — Initial sync window hardcoded to 7 days (P2)

**Spec requirement:** Sync window configurable via `PUT /config` with `syncFrequencySeconds` and initial window settings.
**Actual state:** Hardcoded `7 * 24 * 3600 * 1000` ms lookback in sync logic. Not configurable.
**Impact:** Cannot adjust sync depth for users with different needs.
**Fix:** Make sync window configurable via integration config (see S8.02 config endpoint).

#### S8.08 — Frontend disconnect mutation uses POST (P0)

**Spec requirement:** Frontend disconnect should use DELETE method.
**Actual state:** RTK Query mutation in `gmailApi.ts` uses `method: 'POST'` for disconnect.
**Impact:** Matches current backend (S8.01) but both violate spec. Must fix together.
**Fix:** Update frontend mutation to `method: 'DELETE'` when backend route is fixed (S8.01).

---

## Sprint 9 — Aggregated Inbox

**Spec References:** `docs/features/13-aggregated-inbox.md`

#### S9.01 — Filter parameter mismatch (P1)

**Spec requirement:** Backend accepts individual boolean filter params (`isRead`, `isSalesEmail`, `isArchived`).
**Actual state:** Frontend sends a single `filter` string (e.g., `filter=unread`). Backend doesn't parse this format — it expects individual query params.
**Impact:** Inbox filters silently fail. All emails show regardless of filter selection.
**Fix:** Update frontend to send individual boolean params matching backend expectation, or update backend to parse the `filter` string.

#### S9.02 — Channel filter not implemented (P1)

**Spec requirement:** Multi-channel inbox with channel filter (Email, LinkedIn, WhatsApp as future placeholders).
**Actual state:** Only Email channel exists. No channel field on records. No channel filter in UI or API.
**Impact:** No channel filtering capability.
**Fix:** Add `channel` field to email/conversation records. Add channel filter parameter to list endpoint. Add channel filter tabs in UI.

#### S9.03 — Sort not implemented (P2)

**Spec requirement:** Sort conversations by date (newest/oldest), sender, subject.
**Actual state:** No sort parameter accepted by the backend list endpoint. Results returned in default DynamoDB order.
**Impact:** Cannot reorder inbox conversations.
**Fix:** Add `sortBy` and `sortOrder` query params. Implement in-memory or index-based sorting.

#### S9.04 — Snippet length 200 chars vs spec 80 chars (P2)

**Spec requirement:** Email snippet truncated to 80 characters in list view.
**Actual state:** `extractSnippet()` in `email.service.ts` uses `maxLen=200`.
**Impact:** Snippets are 2.5x longer than spec. Minor UX issue — longer previews in list.
**Fix:** Change `maxLen` to 80 in `extractSnippet()`.

#### S9.05 — Missing isSalesEmail filter in frontend UI (P2)

**Spec requirement:** Toggle to filter sales-related emails.
**Actual state:** Backend supports `isSalesEmail` field (set by AI classification) but no UI toggle exists.
**Impact:** Users cannot filter to see only sales emails.
**Fix:** Add toggle button or filter option in inbox toolbar.

#### S9.06 — Missing archive endpoint (P1)

**Spec requirement:** `POST /inbox/conversations/:id/archive` to archive a conversation.
**Actual state:** No archive route, controller handler, or service method.
**Impact:** Cannot archive conversations.
**Fix:** Add endpoint that sets `archivedAt` timestamp on the conversation/email record.

#### S9.07 — Missing snooze endpoint (P1)

**Spec requirement:** `POST /inbox/conversations/:id/snooze` with `{ until: ISO8601 }`.
**Actual state:** No snooze route exists for inbox conversations.
**Impact:** Cannot snooze inbox conversations.
**Fix:** Add endpoint that sets `snoozedUntil` timestamp. Add scheduled job to un-snooze.

#### S9.08 — Missing unlink deal endpoint (P1)

**Spec requirement:** `DELETE /inbox/conversations/:id/deal` to detach a linked deal from conversation.
**Actual state:** No unlink route exists.
**Impact:** Once a deal is linked to a conversation, it cannot be unlinked.
**Fix:** Add endpoint that clears `dealId` from the conversation record.

#### S9.09 — Bidirectional read state sync not implemented (P1)

**Spec requirement:** Marking an email as read in the app syncs the `\Seen` flag back to Gmail via IMAP.
**Actual state:** Read state is only stored locally in DynamoDB. No IMAP flag sync occurs.
**Impact:** Emails marked as read in Salesler remain unread in Gmail.
**Fix:** On mark-as-read, queue an IMAP command to set `\Seen` flag on the corresponding message.

#### S9.10 — Missing "Create deal from conversation" feature (P1)

**Spec requirement:** `POST /inbox/conversations/:id/deal` to create a new deal from an email conversation.
**Actual state:** No endpoint exists. No UI button for deal creation from inbox.
**Impact:** Cannot create deals directly from email conversations.
**Fix:** Add endpoint and UI button. Pre-populate deal with contact and subject from conversation.

#### S9.11 — Route path mismatch (P2)

**Spec requirement:** Routes under `/inbox/conversations/:id` prefix.
**Actual state:** Frontend calls `/emails/:id`. Backend routes use `/emails/` prefix, not `/inbox/conversations/`.
**Impact:** API contract does not match spec. Functionally works but inconsistent with documentation.
**Fix:** Decide on canonical path (recommend keeping `/emails/` and updating spec, or aliasing both).

#### S9.12 — Missing channel icon badge (P2)

**Spec requirement:** Channel-specific icon (email, LinkedIn, WhatsApp) on each conversation list item.
**Actual state:** No channel icon rendered in conversation list.
**Impact:** No visual indicator of message channel.
**Fix:** Add channel icon component to conversation list items.

#### S9.13 — Real-time event fire-and-forget silent failures (P2)

**Spec requirement:** Real-time events for new emails reliably delivered.
**Actual state:** `publishRealtimeEvent()` uses `.catch()` that only logs a warning. No retry or dead-letter queue.
**Impact:** Missed real-time updates are silently lost.
**Fix:** Acceptable for MVP. Document as known limitation. Consider retry queue for future.

#### S9.14 — Missing sender avatar field (P2)

**Spec requirement:** Sender avatar displayed in conversation list.
**Actual state:** No avatar URL field in email records or API response.
**Impact:** No avatar displayed for email senders.
**Fix:** Resolve avatar from contact record (if exists) or generate gravatar URL from email hash.

#### S9.15 — Frontend `from` field mismatch (P2)

**Spec requirement:** Structured sender object `{ name: string, email: string }` in API response.
**Actual state:** API returns flat `from` (email string) and separate `fromName` field. Frontend expects structured object.
**Impact:** Sender name may not display correctly.
**Fix:** Either restructure API response or update frontend to use `from` + `fromName` separately.

#### S9.16 — No `dealName` in inbox list response (P2)

**Spec requirement:** Linked deal name shown in conversation list for context.
**Actual state:** `dealId` may be stored but `dealName` is not included in list response.
**Impact:** Cannot display deal context in inbox without a separate API call.
**Fix:** Join deal name in the list query or add to response via denormalization.

#### S9.17 — Attachments not implemented (P1)

**Spec requirement:** Email attachments extracted, stored (S3), and displayed with download links.
**Actual state:** No attachment extraction from MIME source. No S3 storage. No attachment field in email records.
**Impact:** Email attachments are silently dropped.
**Fix:** Extract attachments during ingestion, upload to S3, store references in email record, display in UI.

#### S9.18 — MIME parser known defects (P3)

**Spec requirement:** Reliable email body parsing.
**Actual state:** Regex-based parser (`parseBodyFromSource`) has documented defects (TODO M-18): fails on nested multipart, base64, quoted-printable, non-UTF-8.
**Impact:** Some email bodies display garbled text or are empty.
**Fix:** Replace with `mailparser` library as noted in the TODO comment.

#### S9.19 — Route path inconsistency with API contract (P1)

**Spec requirement:** API routes follow `/inbox/conversations/` prefix consistently.
**Actual state:** Backend uses `/emails/` prefix. Multiple routes don't match the spec's `/inbox/conversations/` pattern.
**Impact:** API documentation and implementation are misaligned.
**Fix:** Consolidate on one prefix. Update spec or routes accordingly.

#### S9.20 — No test coverage (P2)

**Spec requirement:** Unit and integration tests for inbox feature.
**Actual state:** Zero test files for inbox/email feature.
**Impact:** No automated verification of inbox functionality.
**Fix:** Add unit tests for email service, repository, and controller.

---

## Sprint 10 — Real-time WebSocket

**Spec References:** `docs/features/27-realtime-websocket.md`

#### S10.01 — `proposal.signed` event never published (P1)

**Spec requirement:** `proposal.signed` real-time event emitted when a proposal is signed/accepted.
**Actual state:** Event type is defined in `REALTIME_EVENTS` constant but no code path ever calls `publishRealtimeEvent` with this event type.
**Impact:** Clients never receive real-time notification of proposal signatures.
**Fix:** Add `publishRealtimeEvent` call in the proposal acceptance/signing handler.

#### S10.02 — Missing event types (P1)

**Spec requirement:** The following event types should be supported: `member.joined`, `member.removed`, `presence.update`, `voice.transcribed`, `ai.brief.ready`, `ping`.
**Actual state:** These event types are not defined in `REALTIME_EVENTS` constant and have no publish or handling code.
**Impact:** Multiple spec-required real-time events are not available.
**Fix:** Add event type definitions. Add publish calls at appropriate trigger points.

#### S10.03 — Missing presence message handler (P1)

**Spec requirement:** WebSocket `presence` action for heartbeat and online status tracking.
**Actual state:** `$connect` and `$disconnect` lambdas handle connection lifecycle but no `presence` action handler exists in the `$default` lambda's action routing.
**Impact:** No online/offline presence tracking or heartbeat processing.
**Fix:** Add `presence` action handler in `$default` lambda. Update connection TTL on heartbeat.

#### S10.04 — Unauthenticated connection grace period (P2)

**Spec requirement:** Not specified in feature doc. Spec expects authentication at connection time.
**Actual state:** A 30-second unauthenticated window exists where connections are accepted before auth validation.
**Impact:** Potential security concern — unauthenticated clients can hold connections briefly.
**Fix:** Verify if this is intentional design. If not, require auth token in `$connect` query string.

#### S10.05 — DynamoDB TTL not configured on table (P0)

**Spec requirement:** Stale WebSocket connections auto-expire via DynamoDB TTL.
**Actual state:** Code sets `ttl` attribute on connection records, but DynamoDB TTL must be explicitly enabled on the table via infrastructure configuration (CDK/CloudFormation). No IaC config enables TTL on the `ttl` attribute.
**Impact:** **Critical** — stale connection records never expire. `broadcast` function sends messages to dead connections indefinitely, causing errors and performance degradation.
**Fix:** Enable TTL on the DynamoDB table's `ttl` attribute in infrastructure configuration.

#### S10.06 — Notification events not in REALTIME_EVENTS (P1)

**Spec requirement:** `notification.created` and `notification.read` events for in-app notification delivery.
**Actual state:** These event types are not defined in the `REALTIME_EVENTS` constant.
**Impact:** In-app notifications cannot be delivered in real-time.
**Fix:** Add `NOTIFICATION_CREATED` and `NOTIFICATION_READ` to `REALTIME_EVENTS`.

#### S10.07 — Proposal realtime events incomplete (P2)

**Spec requirement:** Events for proposal lifecycle: `proposal.viewed`, `proposal.signed`, `proposal.expired`.
**Actual state:** Only `proposal.viewed` event is emitted (from the public proposal view page). `proposal.signed` and `proposal.expired` are not emitted.
**Impact:** Incomplete real-time proposal tracking.
**Fix:** Add event emission for proposal signing and expiration events.

#### S10.08 — ConnectionStatus component invisible when connected (P2)

**Spec requirement:** Visual indicator of WebSocket connection health.
**Actual state:** `ConnectionStatus` component only renders UI for disconnected and reconnecting states. When connected, it renders nothing.
**Impact:** No positive confirmation that real-time connection is active.
**Fix:** Add a subtle "Connected" indicator (e.g., green dot) or keep it hidden by design (document the choice).

#### S10.09 — Inconsistent TTL values (P2)

**Spec requirement:** Consistent connection record TTL.
**Actual state:** `$connect` lambda sets TTL to 2 hours. `$default` lambda (on message received) sets TTL to 24 hours on the same connection record.
**Impact:** TTL value depends on whether the connection has sent a message. Inconsistent behavior.
**Fix:** Standardize TTL to one value (recommend 2 hours with heartbeat-based renewal).

#### S10.10 — Replay log ordering potential issue (P2)

**Spec requirement:** Replay log returns events in chronological order after reconnection.
**Actual state:** Events queried using `createdAt` ISO string sort. Under high throughput, multiple events within the same second may not have guaranteed sub-second ordering.
**Impact:** Edge case — replay events could be slightly out of order under high concurrency.
**Fix:** Add a sequence number or use ULID-based sort key for guaranteed ordering.

#### S10.11 — WS API endpoint IaC configuration incomplete (P2)

**Spec requirement:** WebSocket API Gateway with `$connect`, `$disconnect`, `$default` routes.
**Actual state:** Lambda handlers exist but no CDK/SAM/CloudFormation definition for the WebSocket API Gateway resource and route integrations.
**Impact:** Cannot deploy WebSocket API without manual configuration.
**Fix:** Add WebSocket API Gateway resource and route integrations to IaC templates.

#### S10.12 — Frontend WS URL environment variable not documented (P2)

**Spec requirement:** Frontend connects to WebSocket endpoint.
**Actual state:** Code references `NEXT_PUBLIC_WS_URL` environment variable but it is not listed in `.env.example` or deployment documentation.
**Impact:** Developers may miss configuring the WS URL, causing connection failures.
**Fix:** Add `NEXT_PUBLIC_WS_URL` to `.env.example` with a comment explaining the expected value.

#### S10.13 — Subscription authorization verification gap (P1)

**Spec requirement:** Users can only subscribe to channels they are authorized for (their own workspace).
**Actual state:** `subscribe` action accepts any channel string. No verification that the user's workspace membership matches the subscribed channel (e.g., `workspace:xyz`).
**Impact:** **Security gap** — users could subscribe to other workspaces' events.
**Fix:** Validate that `channelId` matches the user's authenticated workspace before allowing subscription.

#### S10.14 — TTL not enabled on DDB table — stale connections persist (P1)

**Spec requirement:** Same root cause as S10.05.
**Actual state:** Without TTL enabled, stale connection records accumulate. `broadcast` function queries all connections including dead ones, causing `GoneException` errors on send.
**Impact:** Broadcast performance degrades over time. Error logs fill with `GoneException`.
**Fix:** Same fix as S10.05 — enable DynamoDB TTL. Additionally, add `GoneException` handling in broadcast to delete stale records.

#### S10.15 — Backoff parameters not verified (P2)

**Spec requirement:** Exponential backoff with jitter on WebSocket reconnection.
**Actual state:** Frontend `useRealtime` hook implements reconnection backoff but max delay, base delay, and jitter values are hardcoded and not configurable or documented.
**Impact:** Cannot tune reconnection behavior without code changes.
**Fix:** Document current values. Optionally make configurable via environment variables.

---

## Fix Priority Sequence

### Phase 1 — P0 Critical (fix first)

1. **S10.05 / S10.14** — Enable DynamoDB TTL + add GoneException handling in broadcast
2. **S8.01 / S8.08** — Change Gmail disconnect from POST to DELETE (backend + frontend)

### Phase 2 — P1 High (core functionality)

**Sprint 7 Backend:**
3. S7.09 — Fix activity field mismatch (`description` → `body`)
4. S7.01 — Add `snoozedUntil` field to DealRecord
5. S7.02 — Add `notesEditedBy` field
6. S7.03 — Add POST /deals/:id/snooze endpoint
7. S7.04 — Add POST /deals/:id/duplicate endpoint
8. S7.05 — Add POST /deals/bulk-update endpoint
9. S7.06 — Add POST /deals/bulk-delete endpoint
10. S7.07 — Add GET /deals/export CSV endpoint

**Sprint 7 Frontend:**
11. S7.10 — Build Table view
12. S7.11 — Build advanced filters UI
13. S7.12 — Build bulk select & actions toolbar
14. S7.13 — Build snooze UI
15. S7.15 — Fix timeline display (follows S7.09)
16. S7.19 — Add timeline filter chips
17. S7.20 — Add inline reply on email activities

**Sprint 8:**
18. S8.02 — Add sync-now, log, and config endpoints
19. S8.03 — Add missing integration record fields
20. S8.04 — Add SyncEvent record creation

**Sprint 9:**
21. S9.01 — Fix filter parameter mismatch
22. S9.02 — Add channel filter
23. S9.06 — Add archive endpoint
24. S9.07 — Add snooze endpoint
25. S9.08 — Add unlink deal endpoint
26. S9.09 — Add bidirectional read state sync
27. S9.10 — Add create deal from conversation
28. S9.17 — Implement attachments
29. S9.19 — Resolve route path inconsistency

**Sprint 10:**
30. S10.01 — Emit proposal.signed event
31. S10.02 — Add missing event types
32. S10.03 — Add presence handler
33. S10.06 — Add notification events
34. S10.13 — Add subscription authorization check

### Phase 3 — P2 Medium (polish & alignment)

35. S7.08 — Add stages reset endpoint
36. S7.14 — Inline editing (part of S7.10)
37. S7.16 — Pipeline stages management UI
38. S7.17 — CSV export UI
39. S7.18 — Filter state in URL params
40. S8.05 — Migrate to KMS encryption
41. S8.06 — Fix frontend field name mismatch
42. S8.07 — Make sync window configurable
43. S9.03 — Implement sort
44. S9.04 — Fix snippet length (200 → 80)
45. S9.05 — Add isSalesEmail filter UI
46. S9.11 — Resolve route path mismatch
47. S9.12 — Add channel icon badge
48. S9.13 — Document fire-and-forget limitation
49. S9.14 — Add sender avatar
50. S9.15 — Fix frontend `from` field mismatch
51. S9.16 — Add dealName to inbox response
52. S9.20 — Add test coverage
53. S10.04 — Review unauthenticated grace period
54. S10.07 — Emit proposal.expired event
55. S10.08 — ConnectionStatus visibility decision
56. S10.09 — Standardize TTL values
57. S10.10 — Improve replay log ordering
58. S10.11 — Add WS API Gateway IaC
59. S10.12 — Document WS URL env var
60. S10.15 — Document backoff parameters

### Phase 4 — P3 Low (tech debt)

61. S9.18 — Replace regex MIME parser with mailparser library
