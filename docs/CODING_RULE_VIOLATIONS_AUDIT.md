# Coding Rule Violations Audit

**Date:** 2026-06-17
**Scope:** All three packages (frontend, backend, chrome-extension)
**Methodology:** Source-code-only analysis via specialized codebase audit agents. No assumptions, no invented details.

---

## Summary

| Rule | Category | Violations Found | Severity Split |
|------|----------|-----------------|----------------|
| 1 | Typography & Semantic HTML | ~100+ | H: ~50, M: ~50 |
| 2 | Files Over 300 LOC | 47 files (21,627 total lines) | H: 10 (500+ lines), M: 37 (300-500) |
| 3 | Hardcoded Text / No i18n | ~70+ | H: ~40, M: ~30 |
| 4 | RTK Query & Context Management | 4 (2 HIGH, 2 MEDIUM) | H: 2, M: 2 |
| 5 | Dead Code | 10 items | H: 3, M: 7 |

**Grand Total: ~231 violations across 5 rule categories.**

---

## Rule 1: Typography & Semantic HTML Elements

**Principle:** Use the `<Typography>` component and semantic HTML elements instead of raw `<h1>`-`<h6>`, `<p>`, `<span>`, `<label>` elements.

The `Typography` component at `frontend/src/components/Typography.tsx` supports: `displayXl`, `displayLg`, `displayMd`, `h1`-`h6`, `bodyLg`, `bodyMd`, `bodySm`, `bodyXs`, `caption`, `overline`, `label`, `code`. It is already imported in ~100 files but adoption is incomplete.

### Violations by Category

#### 1A. Raw `<h1>` Elements (6 violations)

| File | Line | Current Code | Fix |
|------|------|-------------|-----|
| `src/app/p/[token]/ProposalViewer.tsx` | 136 | `<h1>This proposal link has expired.</h1>` | `<Typography variant="h1">` |
| `src/app/p/[token]/ProposalViewer.tsx` | 147 | `<h1>This link is no longer valid.</h1>` | `<Typography variant="h1">` |
| `src/app/p/[token]/ProposalViewer.tsx` | 160 | `<h1>Proposal accepted!</h1>` | `<Typography variant="h1">` |
| `src/app/p/[token]/ProposalViewer.tsx` | 177 | `<h1>Thanks for letting us know</h1>` | `<Typography variant="h1">` |
| `src/app/p/[token]/ProposalViewer.tsx` | 253 | `<h1>{data.title}</h1>` | `<Typography variant="h1">` |
| `src/app/(app)/dashboard/GreetingBanner.tsx` | 58 | `<h1>{greeting}</h1>` | `<Typography variant="h1">` |

#### 1B. Raw `<h2>` Elements (3 violations)

| File | Line | Fix |
|------|------|-----|
| `src/app/p/[token]/ProposalViewer.tsx` | 274 | `<Typography variant="h2">` |
| `src/app/p/[token]/ProposalViewer.tsx` | 291 | `<Typography variant="h2">` |
| `src/app/(app)/dashboard/WelcomeBanner.tsx` | 56 | `<Typography variant="h2">` |

#### 1C. Raw `<h3>` Elements (4 violations)

| File | Line | Fix |
|------|------|-----|
| `src/components/EmptyState.tsx` | 41 | `<Typography variant="h3">` |
| `src/components/UpgradeModal.tsx` | 47 | `<Typography variant="h3">` |
| `src/app/p/[token]/SignModal.tsx` | 107 | `<Typography variant="h3">` |
| `src/app/p/[token]/DeclineModal.tsx` | 41 | `<Typography variant="h3">` |

#### 1D. Raw `<p>` Elements (~35 violations)

**Shared Components:**
| File | Line(s) | Fix |
|------|---------|-----|
| `src/components/Input.tsx` | 79, 84 | `<Typography variant="bodySm">` |
| `src/components/FormField.tsx` | 34, 39 | `<Typography variant="bodySm">` |
| `src/components/EmptyState.tsx` | 43 | `<Typography variant="bodyXs">` |
| `src/components/UpgradeModal.tsx` | 48, 51, 55 | `<Typography variant="bodySm/bodyXs">` |
| `src/components/StatCard.tsx` | 212, 216 | `<Typography variant="bodyLg/bodyXs">` |
| `src/components/Table.tsx` | 125 | `<Typography variant="bodySm">` |

**Pages:**
| File | Line(s) | Fix |
|------|---------|-----|
| `src/app/(app)/AppShell.tsx` | 223, 225 | `<Typography variant="bodySm/bodyXs">` |
| `src/app/(app)/dashboard/GreetingBanner.tsx` | 61, 65 | `<Typography variant="bodySm">` |
| `src/app/(app)/dashboard/WelcomeBanner.tsx` | 59 | `<Typography variant="bodySm">` |
| `src/app/(app)/dashboard/ProposalDonut.tsx` | 54, 59 | `<Typography variant="overline/bodyLg">` |
| `src/app/(app)/dashboard/PipelineFunnel.tsx` | 42, 45 | `<Typography variant="overline/bodyLg">` |
| `src/app/(app)/dashboard/RevenueChart.tsx` | 74, 77, 155, 158 | `<Typography variant="bodyXs/bodyMd/overline">` |
| `src/app/(app)/dashboard/WinRateChart.tsx` | 35, 40, 55, 58 | `<Typography variant="overline/bodyLg/bodyXs">` |
| `src/app/(app)/dashboard/RecentActivityFeed.tsx` | 81, 97, 119 | `<Typography variant="overline">` |
| `src/app/(app)/contacts/ContactList.tsx` | 222, 225, 229 | `<Typography variant="bodySm/bodyXs">` |
| `src/app/(app)/contacts/CompanyList.tsx` | 174, 178, 183 | `<Typography variant="bodySm/bodyXs">` |
| `src/app/p/[token]/ProposalViewer.tsx` | 137, 138, 161, 178, 292, 312, 318 | `<Typography variant="bodyMd/bodyXs/bodySm">` |
| `src/app/p/[token]/SignModal.tsx` | 152 | `<Typography variant="bodySm">` |
| `src/app/p/[token]/DeclineModal.tsx` | 42, 57 | `<Typography variant="bodySm">` |

#### 1E. Raw `<span>` for Text Display (~40 violations)

**Shared Components:**
| File | Line(s) | Fix |
|------|---------|-----|
| `src/components/StatCard.tsx` | 205 | `<Typography variant="bodySm">` |
| `src/components/WorkspaceSwitcher.tsx` | 99, 101 | `<Typography variant="bodySm/bodyXs">` |
| `src/components/ToggleSwitch.tsx` | 58 | `<Typography variant="bodySm">` |
| `src/components/InlineEdit.tsx` | 59, 73, 148, 169, 217 | `<Typography variant="bodySm">` |

**Pages:**
| File | Line(s) | Fix |
|------|---------|-----|
| `src/app/(app)/AppShell.tsx` | 267, 410 | `<Typography variant="bodySm">` |
| `src/app/(app)/dashboard/ProposalDonut.tsx` | 65, 72, 101, 102, 115, 117 | `<Typography variant="bodySm/bodyXs/bodyLg/caption">` |
| `src/app/(app)/dashboard/PipelineFunnel.tsx` | 47, 59, 61, 64 | `<Typography variant="bodySm/bodyXs/caption">` |
| `src/app/(app)/dashboard/RevenueChart.tsx` | 90, 91, 175, 186 | `<Typography variant="bodySm/bodyXs">` |
| `src/app/(app)/dashboard/WinRateChart.tsx` | 50 | `<Typography variant="caption">` |
| `src/app/(app)/contacts/ContactList.tsx` | 101, 134, 142, 150, 178, 196 | `<Typography variant="bodySm/bodyXs">` |
| `src/app/(app)/contacts/CompanyList.tsx` | 76, 85, 96, 105, 136 | `<Typography variant="bodySm">` |
| `src/app/(app)/dashboard/TodaySchedule.tsx` | 215 | `<Typography variant="bodyXs">` |
| `src/app/(app)/dashboard/NeedsAttentionList.tsx` | 124, 129, 144 | `<Typography variant="bodyXs/bodySm">` |
| `src/app/(app)/settings/billing/PlanComparison.tsx` | 103, 117, 119 | `<Typography variant="bodyXs/bodyMd/bodyXs">` |
| `src/app/(app)/settings/layout.tsx` | 61 | `<Typography variant="bodySm">` |
| `src/app/(app)/settings/integrations/CalendarIntegration.tsx` | 172, 175 | `<Typography variant="bodySm/bodyXs">` |
| `src/app/p/[token]/ProposalViewer.tsx` | 229, 257, 259, 264 | `<Typography variant="bodyMd/bodySm">` |
| `src/app/p/[token]/PricingTable.tsx` | 44, 45, 50, 51, 55, 56 | `<Typography variant="bodySm/bodyMd">` |
| `src/app/(auth)/login/LoginForm.tsx` | 115 | `<Typography variant="bodySm">` |

#### 1F. Raw `<label>` Elements (~20 violations)

| File | Line(s) | Fix |
|------|---------|-----|
| `src/components/Input.tsx` | 25-31 | `<Typography variant="label" as="label">` |
| `src/components/FormField.tsx` | 25-31 | `<Typography variant="label" as="label">` |
| `src/app/p/[token]/SignModal.tsx` | 111, 122, 128, 136, 142 | `<Typography variant="label" as="label">` |
| `src/app/p/[token]/DeclineModal.tsx` | 45 | `<Typography variant="label" as="label">` |
| `src/app/(app)/contacts/[id]/page.tsx` | 367, 409 | `<Typography variant="label" as="label">` |
| `src/app/(app)/deals/[id]/page.tsx` | 450, 484, 742, 773 | `<Typography variant="label" as="label">` |
| `src/app/(app)/proposals/[id]/SendModal.tsx` | 101 | `<Typography variant="label" as="label">` |
| `src/app/(app)/settings/billing/CancelSection.tsx` | 64 | `<Typography variant="label" as="label">` |
| `src/app/(app)/settings/integrations/CalendarIntegration.tsx` | 164 | `<Typography variant="label" as="label">` |
| `src/app/(app)/settings/team/InviteModal.tsx` | 117, 131 | `<Typography variant="label" as="label">` |
| `src/app/(app)/contacts/NewContactModal.tsx` | 201, 249 | `<Typography variant="label" as="label">` |
| `src/app/(auth)/login/LoginForm.tsx` | 89, 109 | `<Typography variant="label" as="label">` |

#### 1G. Semantic HTML — No Violations Found

The codebase uses `<header>`, `<main>`, `<footer>`, `<nav>`, `<aside>`, `<article>`, `<section>` appropriately throughout. The outer `<div>` wrappers are acceptable layout containers.

#### 1H. Missing Alt Text — No Violations Found

The only `<img>` element in the frontend (`ProposalViewer.tsx:226`) has a proper `alt` attribute.

---

## Rule 2: Files Over 300 LOC

**Principle:** All files should be under 300 lines. Code splitting is essential for readability and maintainability.

### 47 Violation Files (sorted by line count)

#### Frontend (24 files)

| # | File | Lines | Suggested Split |
|---|------|-------|-----------------|
| 1 | `src/app/(app)/deals/[id]/page.tsx` | 819 | `DealMetadataCard`, `DealNotesSection`, `DealEmailContext`, `DealDangerZone`, `DealActivityPanel` |
| 2 | `src/app/(app)/contacts/[id]/page.tsx` | 817 | `ContactInfoCard`, `ContactDealList`, `ContactNoteSection`, `ContactActivityHistory` |
| 3 | `src/app/(app)/pipeline/page.tsx` | 632 | `PipelineListView`, `PipelineKanbanView`, `PipelineTableView`, `PipelineToolbar`, `PipelineBulkActions` |
| 4 | `src/app/design/page.tsx` | 573 | Split by component category (Typography, Forms, DataDisplay, Layout) |
| 5 | `src/app/(app)/inbox/EmailThread.tsx` | 570 | `EmailMessage`, `EmailAttachmentList`, `EmailReplyComposer`, `EmailHeader` |
| 6 | `src/app/(app)/proposals/[id]/ProposalEditor.tsx` | 559 | `ProposalToolbar`, `ProposalSectionEditor`, `ProposalSidebar`, `ProposalAiAssist` |
| 7 | `src/app/(app)/deals/[id]/DraftFollowupModal.tsx` | 549 | `DraftContent`, `DraftControls`, `DraftUsageStats`, `DraftStreamOutput` |
| 8 | `src/app/(app)/inbox/page.tsx` | 545 | `InboxToolbar`, `EmailListItem`, `InboxFilterBar`, `ClassificationBadge` |
| 9 | `src/app/(app)/AppShell.tsx` | 508 | `Sidebar`, `TopHeader`, `AppBanners`, `MobileNav`, `navigationConfig.ts` |
| 10 | `src/app/(app)/proposals/page.tsx` | 493 | `ProposalStatsCards`, `ProposalFilterBar`, `ProposalListItem` |
| 11 | `src/app/(app)/contacts/page.tsx` | 465 | `ContactToolbar`, `ContactTable`, `ContactFilterPanel`, `BulkActionBar` |
| 12 | `src/app/(app)/deals/[id]/VoiceMemoList.tsx` | 405 | `VoiceMemoItem`, `VoiceMemoTranscription`, `VoiceMemoSuggestions` |
| 13 | `src/app/(app)/settings/billing/page.tsx` | 398 | `PlanDetailsCard`, `BillingCycleToggle`, `SeatManager`, `TrialBanner` |
| 14 | `src/app/(app)/settings/integrations/page.tsx` | 376 | `GmailIntegrationCard`, `SlackIntegrationCard`, `SmtpSettingsForm` |
| 15 | `src/app/p/[token]/ProposalViewer.tsx` | 333 | `ProposalContent`, `ProposalActions`, `ProposalHeader` |
| 16 | `src/app/(app)/deals/[id]/DealTimeline.tsx` | 327 | `TimelineItem`, `AddNoteForm`, `TimelineFilter` |
| 17 | `src/store/api/dealsApi.ts` | 326 | `dealsApi.core.ts`, `dealsApi.followup.ts`, `dealsApi.voice.ts` |
| 18 | `src/app/(app)/dashboard/DailyBriefCard.tsx` | 325 | `BriefNarrative`, `BriefSettingsButton`, `BriefHeader` |
| 19 | `src/store/api/settingsApi.ts` | 324 | `workspaceApi.ts`, `billingApi.ts`, `auditLogApi.ts`, `brandVoiceApi.ts` |
| 20 | `src/app/(app)/dashboard/RevenueChart.tsx` | 313 | `PeriodSelector`, `ChartTooltip`, `ChartLegend`, `revenueChart.helpers.ts` |
| 21 | `src/app/(app)/settings/workspace/page.tsx` | 310 | `WorkspaceProfileForm`, `WorkspaceDangerZone`, `ChangePasswordForm` |
| 22 | `src/app/(app)/settings/audit-log/page.tsx` | 310 | `AuditLogFilters`, `AuditLogExportButton`, `useAuditLog` hook |
| 23 | `src/app/(app)/settings/brand-voice/BrandVoiceForm.tsx` | 308 | `ToneSelector`, `IndustrySelector`, `PreviewOutput`, `BrandVoiceToolbar` |
| 24 | `src/app/(app)/settings/notifications/page.tsx` | 302 | `PushSubscriptionCard`, `DigestFrequencySelector`, `NotificationChannels` |

#### Backend (19 files)

| # | File | Lines | Suggested Split |
|---|------|-------|-----------------|
| 1 | `src/features/deals/deal.service.ts` | 882 | `deal.service.crud.ts`, `deal.service.stages.ts`, `deal.service.bulk.ts`, `deal.service.extraction.ts` |
| 2 | `src/features/proposals/proposal.service.ts` | 823 | `proposal.service.crud.ts`, `proposal.service.sharing.ts`, `proposal.service.ai.ts`, `proposal.service.pdf.ts` |
| 3 | `src/features/auth/auth.service.ts` | 563 | `auth.service.registration.ts`, `auth.service.login.ts`, `auth.service.password.ts` |
| 4 | `src/features/ai/emailClassification.service.ts` | 540 | `emailClassification.classifier.ts`, `emailClassification.filters.ts`, `emailClassification.validators.ts` |
| 5 | `src/features/calendar/calendar.service.ts` | 519 | `calendar.service.auth.ts`, `calendar.service.sync.ts`, `calendar.service.linking.ts` |
| 6 | `src/features/workspaces/invite.service.ts` | 487 | `invite.service.crud.ts`, `invite.service.email.ts`, `invite.service.acceptance.ts` |
| 7 | `src/features/ai/dealExtraction.service.ts` | 479 | `dealExtraction.classifier.ts`, `dealExtraction.matcher.ts`, `dealExtraction.creator.ts` |
| 8 | `src/lambdas/ai-worker/index.ts` | 439 | `handlers/classifyEmail.ts`, `handlers/extractDeal.ts`, `handlers/generateProposal.ts`, etc. |
| 9 | `src/features/billing/billing.service.ts` | 427 | `billing.service.subscription.ts`, `billing.service.seats.ts`, `billing.service.trials.ts` |
| 10 | `src/features/contacts/contact.service.ts` | 403 | `contact.service.contacts.ts`, `contact.service.companies.ts`, `contact.service.search.ts` |
| 11 | `src/features/followup/followupDraft.service.ts` | 402 | `followupDraft.generator.ts`, `followupDraft.refiner.ts` |
| 12 | `src/features/proposals/proposal.repository.ts` | 374 | `proposal.repository.core.ts`, `proposal.repository.sections.ts`, `proposal.repository.sharing.ts` |
| 13 | `src/features/slack/slack.service.ts` | 371 | `slack.service.auth.ts`, `slack.service.messaging.ts`, `slack.service.channels.ts` |
| 14 | `src/features/email/email.repository.ts` | 337 | `email.repository.writes.ts`, `email.repository.queries.ts`, `email.repository.threads.ts` |
| 15 | `src/features/billing/dodoEvent.service.ts` | 334 | `dodoEvent.validation.ts`, `dodoEvent.subscription.ts`, `dodoEvent.payment.ts` |
| 16 | `src/lambdas/scheduled/index.ts` | 332 | `tasks/briefGeneration.ts`, `tasks/reminders.ts`, `tasks/digests.ts`, `tasks/reconciliation.ts` |
| 17 | `src/features/integrations/integration.repository.ts` | 317 | `integration.repository.core.ts`, `integration.repository.syncEvents.ts` |
| 18 | `src/lib/ses.ts` | 310 | `ses.ts` (core), `ses.templates.ts`, `ses.types.ts` |
| 19 | `src/features/dashboard/dashboard.service.ts` | 310 | `dashboard.service.attention.ts`, `dashboard.service.brief.ts`, `dashboard.service.reminders.ts` |

#### Chrome Extension (4 files)

| # | File | Lines | Suggested Split |
|---|------|-------|-----------------|
| 1 | `src/popup/popup.css` | 435 | `popup.layout.css`, `popup.components.css`, `popup.theme.css` |
| 2 | `src/popup/popup.ts` | 395 | `popup.auth.ts`, `popup.activities.ts`, `popup.context.ts` |
| 3 | `src/content/linkedin-dm.ts` | 382 | `linkedin-dm.scraper.ts`, `linkedin-dm.observer.ts`, `linkedin-dm.sync.ts` |
| 4 | `src/content/twitter.ts` | 339 | `twitter.scraper.ts`, `twitter.observer.ts`, `twitter.sync.ts` |

**Critical Thresholds (files over 500 lines — fix first):**
1. `deal.service.ts` — 882 lines (nearly 3x the limit)
2. `proposal.service.ts` — 823 lines
3. `deal/[id]/page.tsx` — 819 lines
4. `contacts/[id]/page.tsx` — 817 lines
5. `pipeline/page.tsx` — 632 lines
6. `EmailThread.tsx` — 570 lines
7. `auth.service.ts` — 563 lines
8. `ProposalEditor.tsx` — 559 lines
9. `DraftFollowupModal.tsx` — 549 lines
10. `emailClassification.service.ts` — 540 lines

---

## Rule 3: Hardcoded Text (No i18n)

**Principle:** No hardcoded user-facing text. Use translations from `messages/en.json` for internationalization readiness.

### i18n Infrastructure

- **Framework:** `next-intl` with English-only `messages/en.json` and `useTranslations()` hook
- **Backend:** No i18n system exists. All email templates, error messages are hardcoded.

### Frontend Violations (~55)

#### F1. Real-time Toast Notifications — `AppShell.tsx` (6 violations)

| Line | Hardcoded Text |
|------|---------------|
| 139 | `addToast('New deal created', 'success')` |
| 141 | `addToast('Proposal viewed by client', 'info')` |
| 143 | `addToast('Proposal signed!', 'success')` |
| 145 | `addToast('Proposal declined', 'warning')` |
| 147 | `addToast('Proposal link expired', 'warning')` |
| 149 | `addToast('New email received', 'info')` |

#### F2. Profile Dropdown — `AppShell.tsx` (2 violations)

| Line | Hardcoded Text |
|------|---------------|
| 237 | `Profile & Settings` |
| 248 | `Sign out` |

#### F3. Email Verification Banner — `AppShell.tsx` (4 violations)

| Line | Hardcoded Text |
|------|---------------|
| 267 | `Please verify your email address. Check your inbox for a verification link.` |
| 276 | `'Sent!'`, `'Sending...'`, `'Resend email'` |

#### F4. Sidebar — `AppShell.tsx` (2 violations)

| Line | Hardcoded Text |
|------|---------------|
| 96 | `aria-label fallback: 'Back'` |
| 410 | `<span>Collapse</span>` |

#### F5. Zod Validation Messages — Auth Forms (6 violations)

**File:** `src/app/(auth)/signup/SignupForm.tsx`
| Line | Hardcoded Text |
|------|---------------|
| 15 | `'Name is required'` |
| 16 | `'Invalid email address'` |
| 17 | `'Password must be at least 8 characters'` |

**File:** `src/app/(auth)/reset-password/ResetPasswordForm.tsx`
| Line | Hardcoded Text |
|------|---------------|
| 18 | `'Password must be at least 8 characters'` |
| 19 | `'Please confirm your password'` |
| 23 | `'Passwords do not match'` |

#### F6. Public Proposal Viewer — `ProposalViewer.tsx` (16 violations)

Status screens entirely in hardcoded English:
| Line | Hardcoded Text |
|------|---------------|
| 136 | `This proposal link has expired.` |
| 137 | `Please contact the sender for a new link.` |
| 147 | `This link is no longer valid.` |
| 148 | `Please contact the sender for assistance.` |
| 160 | `Proposal accepted!` |
| 161-163 | `Thank you! The sender has been notified...` |
| 166, 179 | `View proposal` |
| 177 | `Thanks for letting us know` |
| 178 | `The sender has been notified.` |
| 245 | `Print` |
| 257, 264 | `Prepared for:` / `Prepared by:` |
| 291 | `Accept this proposal` |
| 292 | `Review the proposal above, then sign to accept.` |
| 312 | `This proposal has been declined.` |

#### F7. Invite Acceptance — `InviteAcceptContent.tsx` (4 violations)

| Line | Hardcoded Text |
|------|---------------|
| 100 | `Go to sign in` |
| 114 | `Go to sign in` |
| 169 | `Sign in to accept` |
| 176 | `Create account` |

#### F8. Settings — Team Invite Modal (4 violations)

| Line | Hardcoded Text |
|------|---------------|
| 90 | `aria-label="Close"` |
| 125 | `<option value="member">Member</option>` |
| 126 | `<option value="owner">Owner</option>` |
| 147 | `Cancel` |

#### F9. Settings — Billing Page (12 violations)

| Line(s) | Hardcoded Text |
|---------|---------------|
| 281 | `Solo trial — {N} day(s) remaining` |
| 285-287 | `Your trial is ending soon...` / `Trial ends on...` |
| 290 | `Subscribe` |
| 305 | `Extend 7 days` |
| 316-317 | `Seats: {N} used of {M}` |
| 331 | `+ Add seat ($49/mo)` |
| 345 | `- Remove seat` |
| 371 | `Try Solo free for 14 days` |
| 233 | `Save 20% with annual billing` |

#### F10. Plan Comparison — `PlanComparison.tsx` (13 violations)

The entire `FEATURES` array (lines 20-34) is hardcoded English:
`'1 channel'`, `'5 channels'`, `'unlimited'`, `'2+ (per seat)'`, `'25/mo'`, `'100/seat/mo'`, `'50/mo'`, `'200/seat/mo'`, `'3'`, `'5/seat'`, `'1,000'`, `'100'`, `'3/seat'`

#### F11. Dashboard — `WelcomeBanner.tsx` (4 violations)

| Line | Hardcoded Text |
|------|---------------|
| 50 | `aria-label="Dismiss"` |
| 57-58 | `Welcome, {firstName}!` |
| 59-61 | `You're all set to close more deals...` |
| 66 | `Get Started` |

#### F12. Dashboard — Pipeline Summary (1 violation)

| File | Hardcoded Text |
|------|---------------|
| `DashboardClient.tsx:162-163` | ``You have ${N} active deal(s) worth ${currency}`` |

#### F13. Admin Shell (1 violation)

| Line | Hardcoded Text |
|------|---------------|
| `AdminShell.tsx:136` | `<span>Collapse</span>` |

#### F14. Contacts Page (4 violations)

| Line | Hardcoded Text |
|------|---------------|
| 360 | `{N} selected` |
| 244 | `contacts.csv` (download filename) |
| 268 | `Export` |
| 370-371 | `Delete` |
| 377 | `Cancel` |

#### F15. Integrations Page (6 violations)

| Line | Hardcoded Text |
|------|---------------|
| 111-115 | `'Connected'`, `'Error'`, `'Inactive'` (status badges) |
| 259 | `Connect more Gmail accounts by upgrading your plan.` |
| 270 | `aria-label="Close"` |

#### F16. Pipeline Settings (2 violations)

| Line | Hardcoded Text |
|------|---------------|
| 44 | ``Stage ${N}`` (default stage name) |
| 191 | `Cancel` |

#### F17. Brand Voice Settings (2 violations)

| Line | Hardcoded Text |
|------|---------------|
| 76 | `Current tone` |
| 78 | `'Professional'` (fallback) |

#### F18. Other (2 violations)

| File | Line | Hardcoded Text |
|------|------|---------------|
| `ContactList.tsx` | 110, 120 | `title="Email"`, `title="Call"` (tooltips) |
| `ContactList.tsx` | 197-198 | `'Select all'`, `'Deselect all'` |
| `ForgotPassword page` | 73 | `label="Email address"` |
| `Settings layout` | 42 | `aria-label="Settings"` |

### Backend Violations (~18)

#### B1. Email Templates — `lib/ses.ts` (5 templates, ~18 strings)

All 5 email template generators contain fully hardcoded English strings:

| Template | Hardcoded Content |
|----------|-------------------|
| `verifyEmail` | Heading, body text, CTA button, footer (4 strings) |
| `resetPassword` | Heading, body text, CTA button, footer (4 strings) |
| `welcome` | Heading, body text, CTA button (3 strings) |
| `teamInvite` | Heading, invitation text, CTA button, footer (4 strings) |
| `notification` | CTA button text, settings link text (2 strings) |

#### B2. Error Messages — `lib/errors.ts` (5 violations)

| Line | Default Message |
|------|----------------|
| 14 | `'Authentication required'` |
| 20 | `'Not authorized'` |
| 32 | `'Not found'` |
| 49 | `'Too many requests'` |
| 57 | ``External service error: ${service}`` |

#### B3. Fallback Error — `middleware/errorHandler.ts` (1 violation)

| Line | Hardcoded Text |
|------|---------------|
| 25 | `'Something went wrong'` |

---

## Rule 4: RTK Query & Context Management

**Principle:** All server data fetching must go through RTK Query. Context/Redux must be the single source of truth for shared state.

### 14 RTK Query API Slices Defined — Pattern is correct, but 4 violations found.

#### VIOLATION 4-1 [HIGH] — Raw `fetch()` bypassing existing RTK Query endpoint

**File:** `src/app/p/[token]/ProposalViewer.tsx`, Lines 76, 114

```tsx
// Scroll depth tracking — uses raw fetch() instead of useRecordScrollDepthMutation
fetch(`${apiUrl}/p/${token}/scroll-depth`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ scrollDepth: milestone, timeOnPageMs: Date.now() - pageLoadTime }),
}).catch(() => {});
```

`publicProposalApi.ts` already has a `recordScrollDepth` endpoint. The `useRecordScrollDepthMutation` hook is exported but never imported. Raw `fetch()` loses: automatic loading/error state, request deduplication, cache invalidation, and RTK middleware integration.

#### VIOLATION 4-2 [HIGH] — Raw `fetch()` with no RTK Query endpoint defined

**File:** `src/app/p/[token]/ProposalViewer.tsx`, Lines 41, 52

```tsx
// View event tracking — endpoint has no RTK Query mutation in publicProposalApi
fetch(`${apiUrl}/p/${token}/view-event`, { method: 'POST', ... }).catch(() => {});
await fetch(`${apiUrl}/p/${token}/view-event`, {
  method: 'POST',
  body: JSON.stringify({ type: 'heartbeat' }),
});
```

The `POST /p/{token}/view-event` endpoint is missing from `publicProposalApi`. Must be added as a mutation.

#### VIOLATION 4-3 [MEDIUM] — localStorage read duplicating Redux hydration

**File:** `src/components/AppInitializer.tsx`, Line 26

```tsx
const hasUser = !!localStorage.getItem(USER_STORAGE_KEY);
```

`hydrateAuth()` already reads from localStorage and populates Redux. This second independent read bypasses Redux as the single source of truth.

#### VIOLATION 4-4 [MEDIUM] — Sidebar collapse state in localStorage not Redux

**Files:** `AppShell.tsx:299,315` and `AdminShell.tsx:47,53`

```tsx
// AppShell.tsx
setCollapsed(localStorage.getItem('sidebar-collapsed') === 'true');
localStorage.setItem('sidebar-collapsed', String(next));
```

Sidebar collapse is a shared UI preference. Should be managed via a Redux slice or context rather than direct localStorage access, which requires SSR workarounds (useEffect-based initialization).

### Correctly Implemented (No Violation)

- All 14 API slices in `src/store/api/` are imported and registered in the store
- All page components use RTK Query hooks for all server data
- `authClient.ts` `fetch()` call is correctly outside RTK Query (it's the foundation the baseQuery depends on)
- `VoiceRecorder.tsx` S3 presigned URL `fetch()` is correct (not an API call)
- Server Component `fetch()` in `p/[token]/page.tsx` is correct (can't use hooks in server components)
- `useRealtime` `sessionStorage` usage is correct (replay cursor should be per-tab-session)
- `PageHeaderContext` and `ToastProvider` are properly created, exported, and integrated

---

## Rule 5: Dead Code

**Principle:** No dead code. All functionality, UI components, and code must be fully integrated.

### Confirmed Dead Code (10 items)

#### 5-1. `src/components/NotificationItem.tsx` — Entire File Unused

Zero imports across the entire frontend. `NotificationBell.tsx` does inline notification rendering instead.

#### 5-2. `src/components/WorkspaceSwitcher.tsx` — Entire File Unused

Zero imports across the entire frontend. The component defines a workspace dropdown with switch-mutation logic that is never rendered.

#### 5-3. `src/components/Chart.tsx` — 4 of 5 Exports Unused

| Dead Export | Line |
|-------------|------|
| `ChartContainer` | 29 |
| `AreaChartWidget` | 77 |
| `LineChartWidget` | 135 |
| `HBarChartWidget` | 179 |

Only `DonutChartWidget` (line 226) is actually used (by `ProposalDonut.tsx`). Each dead chart widget pulls in recharts imports unnecessarily.

#### 5-4. `src/hooks/useFeatureAccess.ts` — Entire Hook Unused

Zero imports. The comment in `lib/pricing.ts` line 3 (`* Used by useFeatureAccess hook`) is stale.

#### 5-5. `src/lib/logger.ts` — Entire File Unused

Zero imports across the frontend. The frontend uses `console.*` directly everywhere.

#### 5-6. `backend/src/lib/cursor.ts` — Both Exports Unused

`encodeCursor` and `decodeCursor` are never imported. Repository files handle cursor encoding inline.

#### 5-7. `swr` — Unused npm Dependency

**Package.json line 31.** Zero imports in `src/`. The project uses RTK Query exclusively.

#### 5-8. `date-fns-tz` — Unused npm Dependency

**Package.json line 20.** Zero imports in `src/`. Only the base `date-fns` package is used.

#### 5-9. `@dnd-kit/sortable` — Unused npm Dependency

**Package.json line 13.** Zero imports. Only `@dnd-kit/core` is used (by `KanbanBoard.tsx`).

#### 5-10. `@dnd-kit/utilities` — Unused npm Dependency

**Package.json line 14.** Zero imports.

### Verified NOT Dead (No False Positives)

- All 14 frontend API slices in `store/api/` are imported and used
- All backend route files in `lambdas/api/routes/` are registered in `app.ts`
- All backend service files are reachable through the import chain
- Chrome extension: zero dead code
- No large blocks of commented-out code found

---

## Priority Matrix

### Critical (Fix First)

| Priority | Rule | Item | Impact |
|----------|------|------|--------|
| P0 | 5-7, 5-8, 5-9, 5-10 | Remove 4 unused npm deps | Bundle size, install time |
| P0 | 5-3 | Remove 4 unused Chart exports | Bundle size (recharts) |
| P0 | 4-1, 4-2 | Fix raw fetch() in ProposalViewer | Architecture integrity |
| P0 | 2-1, 2-2 | Split deal.service.ts (882) & proposal.service.ts (823) | Maintainability |

### High Priority

| Priority | Rule | Item | Impact |
|----------|------|------|--------|
| P1 | 3-B1 | i18n-ize all 5 SES email templates | User-facing, future expansion |
| P1 | 3-F6 | i18n-ize public ProposalViewer status screens | Client-facing page |
| P1 | 2-1→10 | Split all 10 backend files >500 LOC | Code review velocity |
| P1 | 5-1, 5-2 | Remove unused NotificationItem & WorkspaceSwitcher | Dead code cleanup |

### Medium Priority

| Priority | Rule | Item | Impact |
|----------|------|------|--------|
| P2 | 1-A→F | Replace raw HTML elements with Typography (~100 violations) | Visual consistency |
| P2 | 3-F1→F4 | i18n-ize AppShell strings | App shell is seen by all users |
| P2 | 2-11→24 | Split all 14 frontend pages >300 LOC | Component reuse |
| P2 | 4-3, 4-4 | Fix localStorage bypasses in AppInitializer & sidebars | State management |

### Low Priority

| Priority | Rule | Item | Impact |
|----------|------|------|--------|
| P3 | 2-25→47 | Split remaining 23 files >300 LOC | Gradual improvement |
| P3 | 3-F5, F7-F18 | i18n-ize remaining frontend strings | Complete coverage |
| P3 | 5-4, 5-5, 5-6 | Remove unused useFeatureAccess, logger.ts, cursor.ts | Cleanup |
| P3 | 3-B2, B3 | i18n-ize backend error messages | Server-side polish |
