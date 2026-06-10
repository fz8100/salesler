# Sprint 11–15 Compliance Audit Report

**Audit Date:** 2026-06-10
**Scope:** Sprints 11, 12, 13, 14, 15 — verified against source code, PLAN.md, feature specification documents, and skills documents
**Total Findings:** 40

---

## Summary by Priority

| Priority | Count | Description |
|----------|-------|-------------|
| P0 | 6 | Critical — broken functionality, missing UI for completed backend, or spec drift |
| P1 | 16 | High — missing spec-required feature, integration gap, or data mismatch |
| P2 | 18 | Medium — missing UI element, optimization gap, or polish item |

**Breakdown by sprint:**

| Sprint | Feature Scope | Findings | P0 | P1 | P2 |
|--------|---------------|----------|----|----|-----|
| Sprint 11 — Email Classification + Auto Pipeline | Features 06, 10 | 11 | 1 | 2 | 8 |
| Sprint 12 — AI Proposals | Features 18, 19, 20 | 12 | 0 | 5 | 7 |
| Sprint 13 — AI Follow-up Drafts | Feature 17 | 4 | 2 | 2 | 0 |
| Sprint 14 — Voice Memos | Feature 21 | 5 | 0 | 1 | 4 |
| Sprint 15 — Daily Brief / Needs-Attention / Smart Reminders | Features 15, 16, 22 | 8 | 3 | 5 | 0 |

---

## Sprint 11 — Email Classification + Auto Pipeline

**Spec References:** `docs/features/06-auto-built-pipeline.md`, `docs/features/10-email-classification.md`, `skills/ai-features/SKILL.md`

### S11.01 — Multi-thread deal matching not implemented (P0)

**Spec requirement:** Feature 06 specifies topic-similarity matching across threads to group related emails into the same deal. When multiple email threads discuss the same topic/project, they should be linked to a single deal.
**Actual state:** `backend/src/features/email-classification/classification.service.ts` performs single-email classification. Deal creation is 1:1 per classified email — each email spawns a new deal with no cross-thread deduplication. The `matchExistingDeal` logic only checks exact `from` address against recent deals, not topic similarity.
**Impact:** Users will see duplicate deals for the same opportunity when discussions span multiple email threads. This is a core value proposition gap.
**Fix:** Implement topic-similarity matching: extract topic keywords from classified emails, compare against recent deal names/notes using string similarity or embedding distance, and link to existing deal when match score exceeds threshold.

### S11.02 — Confidence threshold mismatch (P1)

**Spec requirement:** Feature 10 specifies a confidence threshold of **0.8** (80%) — emails below this threshold should not auto-create deals.
**Actual state:** `backend/src/features/email-classification/classification.service.ts` uses `0.7` as the `AUTO_PIPELINE_THRESHOLD` constant.
**Impact:** More false-positive deals will be auto-created than intended by the spec. Users may see more irrelevant deals in their pipeline.
**Fix:** Change `AUTO_PIPELINE_THRESHOLD` from `0.7` to `0.8`.

### S11.03 — Missing userArchived feedback in batch classification (P1)

**Spec requirement:** Feature 10 specifies that user-archived deals should feed back into the classification model as negative training signals. The batch classifier should skip or deprioritize senders whose deals were previously archived.
**Actual state:** The `userArchived` field exists on deals (`deal.types.ts`), and the `markNotDeal` endpoint sets it. However, the batch classification flow in `classification.service.ts` does not query or use `userArchived` status from past deals to inform classification of new emails from the same sender.
**Impact:** The system will keep creating deals for senders the user has already marked as non-deals, creating a frustrating feedback loop.
**Fix:** Before classification, query recent archived deals by sender email. Include archived sender history in the classification prompt as negative examples.

### S11.04 — Email classification prompt caching missing (P2)

**Spec requirement:** `skills/ai-features/SKILL.md` mandates prompt caching for all AI features using `cache_control: { type: 'ephemeral' }` on system messages.
**Actual state:** The email classification call in `classification.service.ts` does not include `cache_control` on the system prompt. Each classification request sends the full system prompt without caching.
**Impact:** Higher API costs and latency for email classification, which runs on every batch poll cycle.
**Fix:** Add `cache_control: { type: 'ephemeral' }` to the system message in the Anthropic API call.

### S11.05 — Frontend deal review UI missing (P2)

**Spec requirement:** Feature 06 specifies a UI for reviewing auto-created deals — users should see which deals were auto-created from email classification, with the ability to confirm, edit, or dismiss them.
**Actual state:** Auto-created deals appear in the regular deals list with `source: 'auto_email'` and `sourceClassifierConfidence` fields. However, there is no dedicated review queue, filter, or visual indicator in the frontend to distinguish auto-created deals from manual ones. The pipeline page and deal list have no filter for `source === 'auto_email'`.
**Impact:** Users cannot easily review and validate auto-created deals, reducing trust in the automation.
**Fix:** Add a "Review" tab or filter to the deals list/pipeline page that shows only `source: 'auto_email'` deals, with inline approve/dismiss actions.

### S11.06 — Missing "Mark as Sales" retroactive deal creation (P2)

**Spec requirement:** Feature 10 specifies that when a user marks a non-sales email as sales (false negative correction), the system should retroactively create a deal from that email.
**Actual state:** The `emailFeedback` endpoint in `classification.controller.ts` records the feedback and updates the classification record, but does not trigger deal creation when `userLabel === 'sales'` and the email was previously classified as non-sales.
**Impact:** User corrections don't result in the expected deal creation, reducing the value of the feedback mechanism.
**Fix:** In the feedback handler, when `userLabel === 'sales'` and no deal exists for the email, call `createDealFromEmail` to create the deal retroactively.

### S11.07 — Email feedback doesn't archive linked deals (P2)

**Spec requirement:** Feature 10 specifies that when a user marks a sales email as "not sales" (false positive), any auto-created deal linked to that email should be archived.
**Actual state:** The `emailFeedback` endpoint updates the classification record but does not check for or archive any deal that was auto-created from the reclassified email.
**Impact:** Users must manually find and archive/delete false-positive deals after providing feedback.
**Fix:** In the feedback handler, when `userLabel === 'not_sales'` and the email has a linked deal with `source: 'auto_email'`, set `userArchived: true` on that deal.

### S11.08 — Missing userId in recordUsage calls (P2)

**Spec requirement:** `skills/ai-features/SKILL.md` specifies that AI usage records should include `userId` for per-user attribution and quota enforcement.
**Actual state:** The `recordUsage` calls in `classification.service.ts` pass `workspaceId` and feature name but do not include `userId`. The `ai-usage.repository.ts` `recordUsage` method accepts `userId` as an optional parameter.
**Impact:** Cannot attribute AI usage to individual users for per-user billing or analytics.
**Fix:** Pass the `userId` (from the integration owner or scheduler context) to `recordUsage` calls.

### S11.09 — Email classification user feedback loop UI missing (P2)

**Spec requirement:** Feature 10 specifies a UI for users to provide feedback on email classifications — thumbs up/down or "This is sales"/"Not sales" buttons on classified emails.
**Actual state:** The backend `POST /email-classification/:emailId/feedback` endpoint exists and works. However, no frontend component renders feedback buttons on emails. The inbox page (`inbox/page.tsx`) and email thread view (`EmailThread.tsx`) have no classification feedback UI.
**Impact:** Users have no way to provide feedback on email classifications from the UI, making the feedback loop non-functional.
**Fix:** Add feedback buttons (e.g., "Sales" / "Not sales" toggle) to the email thread view when the email has classification data. Wire to the feedback API endpoint.

### S11.10 — Model version not tracked in usage records (P2)

**Spec requirement:** `skills/ai-features/SKILL.md` specifies tracking the model version used for each AI call in usage records.
**Actual state:** The `recordUsage` method in `ai-usage.repository.ts` records `feature`, `inputTokens`, `outputTokens`, `cachedTokens`, and `costCents` but does not include a `model` or `modelVersion` field.
**Impact:** Cannot audit which model version was used for cost reconciliation or debugging classification quality issues.
**Fix:** Add `model: string` parameter to `recordUsage` and store it in the usage record.

### S11.11 — Batch classification lacks rate limiting (P2)

**Spec requirement:** Feature 10 specifies processing emails in batches with appropriate rate limiting to avoid API throttling.
**Actual state:** The batch classifier processes all pending emails sequentially but has no explicit rate limiting, backoff, or concurrency control. If a large backlog of emails exists (e.g., initial sync of 30 days), all are processed in rapid succession.
**Impact:** Risk of API rate limiting from Anthropic, causing failed classifications and potential data loss.
**Fix:** Add configurable batch size and inter-batch delay. Implement exponential backoff on 429 responses.

---

## Sprint 12 — AI Proposals

**Spec References:** `docs/features/18-ai-proposal-generation.md`, `docs/features/19-proposal-editor.md`, `docs/features/20-public-proposal-esign.md`

### S12.01 — Status enum missing 'ready' and 'expired' statuses (P1)

**Spec requirement:** Feature 18 defines proposal lifecycle statuses: `draft`, `ready`, `sent`, `viewed`, `signed`, `declined`, `expired`.
**Actual state:** `backend/src/features/proposals/proposal.types.ts` defines status as `'draft' | 'sent' | 'viewed' | 'accepted' | 'declined'`. The statuses `ready`, `expired`, and `signed` are missing. The spec uses `signed` but the implementation uses `accepted`.
**Impact:** Proposals cannot be marked as "ready for review before sending" or track expiration. The `accepted` vs `signed` mismatch may cause confusion in frontend display and analytics.
**Fix:** Update the status union type to include `ready`, `expired`, and rename `accepted` to `signed` (or alias both). Add expiration check logic that transitions status to `expired` after `expiresAt` date passes.

### S12.02 — AI prompt endpoint naming mismatch (P1)

**Spec requirement:** Feature 19 specifies `POST /proposals/:id/ai-edit` for AI-assisted section editing with natural language instructions.
**Actual state:** The implemented endpoint is `POST /proposals/:id/regenerate-section` in `proposal.routes.ts`. The request body schema and behavior match the spec, but the URL path differs.
**Impact:** Frontend must use the actual endpoint path. If external API documentation references the spec path, it will 404.
**Fix:** Either rename the route to `/ai-edit` for spec compliance, or add `/ai-edit` as an alias route pointing to the same handler. Update any documentation referencing the old path.

### S12.03 — Proposal templates repository missing (P1)

**Spec requirement:** Feature 18 specifies a template system where users can save, list, and reuse proposal templates. Templates should be stored per-workspace with name, sections structure, and styling presets.
**Actual state:** The `proposal.service.ts` uses hardcoded default section structures when generating proposals. There is no `ProposalTemplate` type, no templates table/partition in DynamoDB, no CRUD endpoints for templates, and no frontend template management UI.
**Impact:** Users cannot create reusable proposal templates, reducing efficiency for teams that send similar proposals frequently.
**Fix:** Create `ProposalTemplate` type, repository methods (create, list, get, delete), API endpoints, and frontend template selector in the proposal creation flow.

### S12.04 — proposal.signed event not consumed by frontend (P1)

**Spec requirement:** Feature 20 specifies that when a proposal is signed via the public viewer, a real-time event should notify the proposal owner in the app (toast notification, dashboard update, activity feed entry).
**Actual state:** The backend publishes a `PROPOSAL_SIGNED` (or `PROPOSAL_ACCEPTED`) event via EventBridge and broadcasts over WebSocket. However, the frontend `useRealtime` hook in the proposals page does not listen for this event type. The `AppShell.tsx` real-time listener also does not handle proposal events.
**Impact:** Users are not notified in real-time when a client signs their proposal. They must manually refresh to see status changes.
**Fix:** Add `proposal.signed` event handler in the proposals page or AppShell real-time listener. Show a toast notification and invalidate the proposals query cache.

### S12.05 — Free tier e-signature blocking UX weak (P1)

**Spec requirement:** Feature 20 specifies that free-tier users should see a clear upgrade prompt when attempting to use e-signature features, with a smooth upgrade flow.
**Actual state:** The backend returns a 402 status when free-tier users attempt signature operations. The frontend catches this error but only shows a generic error message. There is no dedicated upgrade modal, no feature comparison, and no link to the billing page.
**Impact:** Free-tier users see a confusing error instead of a helpful upgrade prompt, leading to frustration and missed conversion opportunities.
**Fix:** Create an upgrade prompt modal that shows the feature comparison and links to the billing/subscription page. Display it when the 402 response is received.

### S12.06 — Public viewer bot filtering missing (P2)

**Spec requirement:** Feature 20 specifies filtering out bot views from proposal analytics. Views from known bot user agents (Googlebot, bingbot, etc.) and views shorter than 5 seconds should not count toward view statistics.
**Actual state:** The `recordView` method in `proposal.service.ts` records all views without checking the user agent or implementing a minimum view duration. The public viewer endpoint receives the request and immediately records a view.
**Impact:** Proposal view counts may be inflated by search engine crawlers, link preview bots, and accidental clicks, making analytics unreliable.
**Fix:** Add user-agent filtering against a bot UA list. Implement a 5-second debounce — either via a separate "confirm view" endpoint called after 5s, or by recording a provisional view and confirming it with a follow-up request.

### S12.07 — Scroll depth tracking incomplete (P2)

**Spec requirement:** Feature 20 specifies tracking scroll depth on the public proposal viewer — how far down the page the viewer scrolled, reported as a percentage.
**Actual state:** The public viewer frontend (`proposal-viewer/page.tsx` or equivalent) does not implement scroll depth tracking. No Intersection Observer or scroll event listener reports depth back to the API. The backend `recordView` method does not accept or store a `scrollDepth` field.
**Impact:** Cannot measure engagement depth on proposals, limiting analytics value.
**Fix:** Add a scroll depth tracker (Intersection Observer on section headings or scroll percentage calculation) to the public viewer. Send depth data to a `PATCH /proposals/:token/view` endpoint periodically or on page unload.

### S12.08 — Signature image stored in DDB base64 instead of S3+KMS (P2)

**Spec requirement:** Feature 20 specifies storing signature images in S3 with KMS encryption for security and compliance, with only a reference stored in DynamoDB.
**Actual state:** The `acceptProposal` method in `proposal.service.ts` stores the signature data (base64-encoded image) directly in the DynamoDB proposal record under the `signatureData` field.
**Impact:** DynamoDB item size increases significantly with signature images (can be 50-200KB base64). This approaches DynamoDB's 400KB item size limit. Also, signature data in DDB is encrypted at rest but not with a customer-managed KMS key, which may be a compliance concern.
**Fix:** Upload signature image to S3 with SSE-KMS encryption. Store only the S3 key reference in the DDB record. Add a signed URL generator for viewing the signature.

### S12.09 — Section-level visibility tracking not implemented (P2)

**Spec requirement:** Feature 20 (V1.5 scope) specifies tracking which sections of a proposal the viewer spent time on, using Intersection Observer to report section-level engagement.
**Actual state:** No section-level tracking exists in the public viewer or backend. This was noted as V1.5 scope in the feature doc.
**Impact:** Limited analytics granularity — cannot tell which sections engaged the viewer.
**Fix:** Implement Intersection Observer on each proposal section in the public viewer. Report visible sections and time-in-view to the backend. Store per-section engagement data.

### S12.10 — Proposal PDF export missing (P2)

**Spec requirement:** Feature 19 specifies the ability to export a proposal as a PDF for offline sharing or printing.
**Actual state:** No PDF export endpoint or frontend button exists. The proposal can only be shared via the public link.
**Impact:** Users who need to send proposals via channels that don't support links (certain enterprise procurement processes) cannot share proposals.
**Fix:** Add a server-side PDF rendering service (e.g., Puppeteer/Chromium headless) or client-side PDF generation (e.g., html2pdf.js). Add "Export PDF" button to the proposal editor.

### S12.11 — Proposal duplication not implemented (P2)

**Spec requirement:** Feature 18 specifies the ability to duplicate an existing proposal as a starting point for a new one.
**Actual state:** No duplicate endpoint exists in `proposal.routes.ts`. No "Duplicate" action in the frontend proposals list.
**Impact:** Users must recreate proposals from scratch or manually copy content.
**Fix:** Add `POST /proposals/:id/duplicate` endpoint that clones the proposal with a new ID and `draft` status. Add "Duplicate" action to the proposals list UI.

### S12.12 — Proposal version history missing (P2)

**Spec requirement:** Feature 19 specifies tracking version history of proposal edits, allowing users to see and potentially revert to previous versions.
**Actual state:** Proposals are updated in place with no version tracking. The `updatedAt` timestamp changes but previous content is lost.
**Impact:** Users cannot undo destructive edits or track the evolution of a proposal.
**Fix:** Store version snapshots on each save (either as separate DDB items with version number SK, or as a versions array within the proposal record). Add version history UI.

---

## Sprint 13 — AI Follow-up Drafts

**Spec References:** `docs/features/17-ai-followup-drafts.md`, `skills/ai-features/SKILL.md`

### S13.01 — Model selection mismatch (P1)

**Spec requirement:** Feature 17 and `skills/ai-features/SKILL.md` specify using **Claude Sonnet** (claude-sonnet-4-20250514) for follow-up draft generation, as it requires nuanced writing with context understanding.
**Actual state:** `backend/src/features/followup/followup.service.ts` uses `claude-haiku-4-5-20250514` (Haiku) for draft generation. Haiku is specified for classification tasks, not generation tasks.
**Impact:** Lower quality follow-up drafts due to using a smaller, faster model instead of the more capable Sonnet model. Users may find the generated text less natural and contextually appropriate.
**Fix:** Change the model constant from `claude-haiku-4-5-20250514` to `claude-sonnet-4-20250514` in the followup service.

### S13.02 — Cold outreach case not explicitly handled (P1)

**Spec requirement:** Feature 17 specifies handling cold outreach scenarios — when drafting a follow-up for a deal with no prior email thread (no `threadId`), the system should generate an initial outreach email rather than a reply.
**Actual state:** The `draftFollowup` method requires either a `dealId` or `threadId`. When only a `dealId` is provided with no thread, the service attempts to fetch email context but may fail or produce a reply-style draft without proper outreach framing.
**Impact:** Users creating cold outreach follow-ups get drafts that read like replies to non-existent conversations, which is confusing and unprofessional.
**Fix:** Add explicit cold outreach handling: detect when no thread exists, adjust the prompt to generate an initial outreach email (not a reply), and omit reply headers (In-Reply-To, References).

### S13.03 — Endpoint URL drift from spec (P0)

**Spec requirement:** Feature 17 specifies the endpoint as `POST /deals/:id/draft-followup` — scoped to a specific deal.
**Actual state:** The implemented endpoint is `POST /followup/draft` with `dealId` as a body parameter. The frontend RTK Query also uses `/followup/draft`.
**Impact:** The endpoint works functionally but deviates from the spec URL structure. This is a spec drift issue — if API documentation or external integrations reference the spec path, they will 404. The current implementation is more flexible (allows threadId without dealId) but doesn't match the documented API.
**Fix:** Either update the spec to match the implementation, or add the spec-compliant route as an alias. Since the implementation is arguably more flexible, documenting the actual endpoint is the pragmatic approach.

### S13.04 — Free tier UX friction — no pre-emptive tier check (P0)

**Spec requirement:** Feature 17 specifies that free-tier users should see a clear indication of their remaining AI draft quota before attempting to generate, and an upgrade prompt when quota is exhausted.
**Actual state:** The backend enforces quota limits and returns 402 when exhausted. The frontend `FollowupModal` catches the 402 error and shows a generic error message. However, there is no pre-emptive check — the user fills out the form (selects tone, length, writes context) and only discovers they're out of quota after clicking "Generate," losing their input context.
**Impact:** Poor user experience — users invest effort configuring a draft only to be blocked at the last step with no prior warning.
**Fix:** Add a quota check query (e.g., `GET /followup/usage`) called when the modal opens. Display remaining quota count. If quota is 0, show the upgrade prompt immediately instead of the draft form.

---

## Sprint 14 — Voice Memos

**Spec References:** `docs/features/21-voice-memos.md`

### S14.01 — Missing Pause/Resume in voice recorder (P1)

**Spec requirement:** Feature 21 specifies pause/resume functionality during voice recording, allowing users to pause mid-recording and resume without starting over.
**Actual state:** The voice recorder component (`VoiceRecorder.tsx` or equivalent) implements start and stop controls but has no pause/resume state or button. The `MediaRecorder` API supports `pause()` and `resume()` methods, but they are not utilized.
**Impact:** Users who need to pause (e.g., to look up information, handle an interruption) must stop and restart, losing their previous recording content.
**Fix:** Add pause/resume state management and UI buttons. Use `mediaRecorder.pause()` and `mediaRecorder.resume()`. Show a "Paused" indicator with elapsed time frozen.

### S14.02 — Audio playback speed control missing (P2)

**Spec requirement:** Feature 21 specifies playback speed controls (1x, 1.5x, 2x) on the voice memo player, allowing users to review recordings faster.
**Actual state:** The voice memo player renders a basic `<audio>` element or custom player without speed controls. The `HTMLAudioElement.playbackRate` property is not exposed in the UI.
**Impact:** Users reviewing long voice memos cannot speed up playback, reducing efficiency.
**Fix:** Add a speed selector dropdown/button group next to the play controls. Set `audioElement.playbackRate` to the selected speed (1, 1.5, 2).

### S14.03 — Download MP3 button missing (P2)

**Spec requirement:** Feature 21 specifies a download button allowing users to download the original audio file of a voice memo.
**Actual state:** Voice memos display transcript and summary but have no download link for the audio file. The audio is stored in S3 and accessible via pre-signed URL, but no "Download" action is exposed in the UI.
**Impact:** Users cannot save voice memos locally for backup or sharing outside the app.
**Fix:** Add a "Download" button to the voice memo card. Generate a pre-signed S3 URL (or use the existing upload URL pattern) with `Content-Disposition: attachment` header.

### S14.04 — S3 lifecycle policy not configured (P2)

**Spec requirement:** Feature 21 specifies an S3 lifecycle policy to automatically delete voice memo audio files after a configurable retention period (default 90 days) to manage storage costs.
**Actual state:** No S3 lifecycle rule is configured on the voice memo bucket. Audio files persist indefinitely, accumulating storage costs.
**Impact:** Unbounded S3 storage growth. For a multi-tenant SaaS, this could become a significant cost driver.
**Fix:** Add an S3 lifecycle rule via IaC (CDK/CloudFormation) to transition objects to Glacier after 30 days and delete after 90 days. Make the retention period configurable per workspace tier.

### S14.05 — Voice memo waveform visualization missing (P2)

**Spec requirement:** Feature 21 specifies a visual waveform display during recording and playback, giving users visual feedback of audio levels.
**Actual state:** The recorder shows a timer and record/stop buttons but no waveform visualization. No `AnalyserNode` or `AudioContext` is used to generate waveform data.
**Impact:** Users lack visual feedback during recording (is the mic picking up sound? how loud am I?), reducing confidence in the recording.
**Fix:** Use `AudioContext.createAnalyser()` to get frequency/time-domain data. Render a simple canvas or SVG waveform bar visualization during recording and playback.

---

## Sprint 15 — Daily Brief / Needs-Attention / Smart Reminders

**Spec References:** `docs/features/15-ai-daily-brief.md`, `docs/features/16-needs-attention-ranking.md`, `docs/features/22-smart-reminders.md`

### S15.01 — Frontend Needs-Attention panel missing (P0)

**Spec requirement:** Feature 16 specifies a "Needs Attention" panel on the dashboard showing deals ranked by urgency, with color-coded priority indicators (red/amber/green), brief AI-generated reasoning for each deal, and quick-action buttons (snooze, follow up, view deal).
**Actual state:** The backend is fully implemented — `dashboard.service.ts` has `getNeedsAttention()` which scores deals based on days in stage, deal value, last activity recency, snooze status, and close date proximity. The API endpoint `GET /dashboard/needs-attention` returns scored and ranked deals. **However, no frontend component exists to display this data.** The dashboard page (`DashboardClient.tsx`) does not import, render, or query the needs-attention endpoint.
**Impact:** A core AI-powered feature is completely invisible to users despite being fully functional on the backend. This is one of the highest-value features for CRM users.
**Fix:** Create a `NeedsAttentionPanel.tsx` component. Use RTK Query hook for `GET /dashboard/needs-attention`. Render ranked deal cards with priority badges, AI reasoning, and action buttons. Add to `DashboardClient.tsx` layout grid.

### S15.02 — Frontend Reminders panel missing (P0)

**Spec requirement:** Feature 22 specifies a "Smart Reminders" panel showing upcoming and overdue reminders with snooze/dismiss/complete actions. The panel should show on the dashboard and be accessible from the sidebar.
**Actual state:** The backend is fully implemented — `dashboard.service.ts` has `getReminders()` which generates reminders for: deals with close dates approaching, deals stale in stage, deals with high values needing attention, and snoozed deals waking up. The API endpoint `GET /dashboard/reminders` returns typed reminder objects with `type`, `title`, `description`, `dueDate`, `priority`, and `dealId`. **However, no frontend component exists to display reminders.** The dashboard page does not query or render reminders.
**Impact:** Users receive no proactive reminders about deals needing attention, defeating the purpose of the smart reminders feature.
**Fix:** Create a `RemindersPanel.tsx` component. Use RTK Query hook for `GET /dashboard/reminders`. Render reminder cards grouped by priority with action buttons. Add to `DashboardClient.tsx` and optionally to the sidebar as a badge count.

### S15.03 — Brief email delivery not implemented (P0)

**Spec requirement:** Feature 15 specifies that the daily brief should be delivered via email in addition to being available in the app. Users should receive a formatted HTML email with their daily brief summary each morning.
**Actual state:** The `generateBrief` method in `dashboard.service.ts` generates the brief content and stores it in DynamoDB. The scheduled Lambda triggers brief generation. **However, no email delivery step exists.** There is no SES/email integration in the brief generation flow. The brief is only accessible via the `GET /dashboard/brief` API endpoint.
**Impact:** Users who don't log into the app daily miss their brief entirely. Email delivery is a key engagement driver for CRM tools.
**Fix:** After generating the brief, format it as HTML email using an email template. Send via SES to the workspace owner/members who have email briefs enabled. Add a user preference toggle for brief email opt-in/out.

### S15.04 — Hardcoded $500K threshold instead of $5K (P1)

**Spec requirement:** Feature 16 specifies that high-value deals (above **$5,000**) should receive a scoring boost in the needs-attention algorithm.
**Actual state:** `backend/src/features/dashboard/dashboard.service.ts` in `getNeedsAttention()` uses `500000` (i.e., $500,000) as the high-value threshold: `if (deal.value > 500000) score += 15`.
**Impact:** Only deals worth over half a million dollars get the high-value boost, which is unrealistic for most SMB users. A $50K deal — clearly high-value for most businesses — gets no priority boost. This is a **100x error** from the intended $5K threshold.
**Fix:** Change `500000` to `5000` in the needs-attention scoring logic.

### S15.05 — Missing 2 reminder types: meeting follow-up and re-engagement (P1)

**Spec requirement:** Feature 22 specifies 5 reminder types: (1) close date approaching, (2) stale in stage, (3) high value needing attention, (4) **meeting follow-up**, and (5) **re-engagement** for cold deals.
**Actual state:** `dashboard.service.ts` `getReminders()` implements 3 types: close-date, stale-in-stage, and high-value. The `meeting_followup` and `re_engagement` types are not generated.
**Impact:** Users don't get reminders to follow up after meetings or to re-engage cold deals, missing two important workflow triggers.
**Fix:** Add `meeting_followup` reminder generation — query deals with recent meeting activities (from deal activities timeline) and create reminders for follow-up 24h after. Add `re_engagement` reminder — identify deals with no activity for 14+ days that are still open and not snoozed.

### S15.06 — No activity check before brief generation (P1)

**Spec requirement:** Feature 15 specifies that the daily brief should only be generated and sent when there is meaningful activity to report. If no deals have changed, no new emails arrived, and no reminders are due, the brief should be skipped to avoid "empty brief" noise.
**Actual state:** The scheduled Lambda calls `generateBrief()` unconditionally for all workspaces. Even if a workspace has zero activity, a brief is generated and stored.
**Impact:** Users in quiet periods receive daily briefs with no meaningful content ("No new deals, no changes"), which trains them to ignore briefs. This reduces engagement with the feature when it does have valuable information.
**Fix:** Before generating the brief, check if there is any activity since the last brief (new deals, stage changes, emails received, reminders due). If no activity, skip brief generation and optionally store a "no activity" flag.

### S15.07 — Generic priority reasoning instead of AI-derived (P1)

**Spec requirement:** Feature 16 specifies that the needs-attention ranking should include **AI-generated reasoning** for why each deal needs attention — e.g., "This deal has been in Negotiation for 12 days (avg is 5) and the close date is in 3 days."
**Actual state:** The `getNeedsAttention()` method generates a `reason` string using template literals with basic variable substitution: `${deal.daysInStage} days in stage, last activity ${daysAgo} days ago`. This is not AI-generated — it's a simple string concatenation.
**Impact:** The reasoning lacks the nuanced, contextual analysis that an AI model could provide. It reads as robotic rather than insightful.
**Fix:** For the top-N deals (e.g., top 5 by score), make a brief AI call with deal context to generate a 1-2 sentence natural language explanation of why the deal needs attention. Fall back to template strings for lower-priority deals to manage API costs.

### S15.08 — Missing "snoozed until now" scoring signal (P1)

**Spec requirement:** Feature 16 specifies that deals whose snooze period has just ended should receive a scoring boost, surfacing them in the needs-attention panel as "This deal's snooze period ended today — time to follow up."
**Actual state:** The `getNeedsAttention()` scoring checks if a deal is currently snoozed (and skips it) but does not check for deals whose `snoozedUntil` date is in the past (i.e., snooze just expired). Recently un-snoozed deals are scored the same as any other active deal.
**Impact:** Deals that a user deliberately snoozed "to revisit later" don't get prioritized when their snooze expires, defeating the purpose of the snooze feature.
**Fix:** In the scoring logic, check if `snoozedUntil` is in the past and within the last 24 hours. If so, add a scoring boost (e.g., +20) and include "Snooze period ended" in the reason.

---

## Resolution Priority Matrix

### Immediate (P0) — 6 items

| ID | Sprint | Finding | Effort |
|----|--------|---------|--------|
| S11.01 | 11 | Multi-thread deal matching | High |
| S13.03 | 13 | Endpoint URL drift | Low |
| S13.04 | 13 | Free tier UX — no pre-emptive quota check | Medium |
| S15.01 | 15 | Frontend Needs-Attention panel missing | Medium |
| S15.02 | 15 | Frontend Reminders panel missing | Medium |
| S15.03 | 15 | Brief email delivery not implemented | Medium |

### High Priority (P1) — 16 items

| ID | Sprint | Finding | Effort |
|----|--------|---------|--------|
| S11.02 | 11 | Confidence threshold 0.7 → 0.8 | Trivial |
| S11.03 | 11 | userArchived feedback loop | Medium |
| S12.01 | 12 | Status enum missing states | Low |
| S12.02 | 12 | AI edit endpoint naming | Low |
| S12.03 | 12 | Proposal templates repository | High |
| S12.04 | 12 | proposal.signed not consumed by frontend | Low |
| S12.05 | 12 | Free tier e-signature upgrade UX | Medium |
| S13.01 | 13 | Model mismatch (Haiku → Sonnet) | Trivial |
| S13.02 | 13 | Cold outreach not handled | Medium |
| S14.01 | 14 | Pause/Resume voice recorder | Low |
| S15.04 | 15 | $500K → $5K threshold fix | Trivial |
| S15.05 | 15 | Missing 2 reminder types | Medium |
| S15.06 | 15 | No activity check before brief | Low |
| S15.07 | 15 | Generic vs AI-derived reasoning | Medium |
| S15.08 | 15 | Snoozed-until-now scoring signal | Low |

### Medium Priority (P2) — 18 items

| ID | Sprint | Finding | Effort |
|----|--------|---------|--------|
| S11.04 | 11 | Prompt caching missing | Trivial |
| S11.05 | 11 | Frontend deal review UI | Medium |
| S11.06 | 11 | Mark-as-sales retroactive deal creation | Low |
| S11.07 | 11 | Feedback → archive linked deals | Low |
| S11.08 | 11 | Missing userId in recordUsage | Trivial |
| S11.09 | 11 | Email feedback UI missing | Medium |
| S11.10 | 11 | Model version not tracked | Trivial |
| S11.11 | 11 | Batch classification rate limiting | Low |
| S12.06 | 12 | Public viewer bot filtering | Medium |
| S12.07 | 12 | Scroll depth tracking | Medium |
| S12.08 | 12 | Signature in DDB → S3+KMS | Medium |
| S12.09 | 12 | Section-level visibility tracking | High |
| S12.10 | 12 | PDF export missing | High |
| S12.11 | 12 | Proposal duplication | Low |
| S12.12 | 12 | Proposal version history | High |
| S14.02 | 14 | Audio playback speed control | Low |
| S14.03 | 14 | Download MP3 button | Low |
| S14.04 | 14 | S3 lifecycle policy | Low |

---

## Correctly Implemented (No Action Required)

The following spec requirements were verified as correctly implemented:

### Sprint 11
- Email classification with Claude Haiku — structured output with `is_sales`, `confidence`, `deal_name`, `summary`
- Batch classification triggered by IMAP poller
- Classification results stored in DynamoDB with correct PK/SK pattern
- Auto-deal creation from classified emails with `source: 'auto_email'`
- RTK Query endpoints for classification status

### Sprint 12
- Full proposal CRUD (create, read, update, delete, list)
- AI proposal generation with deal context, Claude Sonnet, structured sections output
- Prompt caching on proposal generation system prompt
- Quota enforcement per workspace tier
- Public proposal viewer with token-based access
- View tracking (basic — records viewer IP and timestamp)
- Accept/decline flow with optional signature
- Real-time events for proposal status changes (backend)
- Section reordering and drag-and-drop in editor

### Sprint 13
- Follow-up draft generation with deal context and email thread history
- Tone variants (professional, friendly, assertive, casual)
- Length variants (short, medium, long)
- Draft refinement/regeneration with user instructions
- Prompt caching on system message
- AI usage tracking and quota enforcement
- SMTP sending with user signature append
- Activity recording on send
- WebSocket streaming of draft generation progress
- Polling fallback for draft status

### Sprint 14
- Voice memo recording UI (start/stop)
- S3 pre-signed URL upload flow
- Deepgram transcription integration
- Claude Sonnet extraction (action items, key points, summary)
- Tier gating (paid-only feature)
- Quota enforcement (minutes per month)
- Real-time events for memo processing status
- RTK Query endpoints for voice memo CRUD

### Sprint 15
- Daily brief generation with AI summary (Claude Sonnet)
- Needs-attention scoring algorithm (days in stage, value, recency, close date)
- Reminders generation (3 of 5 types: close-date, stale-stage, high-value)
- Scheduled Lambda trigger for brief/reminders generation
- API endpoints: GET /dashboard/brief, GET /dashboard/needs-attention, GET /dashboard/reminders
- Brief content stored in DynamoDB with workspace partition
