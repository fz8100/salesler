# App Screen Specifications

Reference docs for v1 build. One markdown per screen — purpose, layout, sections, functionality, states, interactions, API endpoints, and edge cases. Designed for use with Claude CLI during implementation.

**App hosted at:** `app.[your-domain].com`

---

## Screen Index

### Auth Flow (01-06)

| # | Screen | Route | Purpose |
|---|---|---|---|
| 01 | [Signup](./01-auth-signup.md) | `/signup` | Create account |
| 02 | [Login](./02-auth-login.md) | `/login` | Sign in |
| 03 | [Forgot Password](./03-auth-forgot-password.md) | `/forgot-password` | Request reset email |
| 04 | [Reset Password](./04-auth-reset-password.md) | `/reset-password?token=` | Complete reset |
| 05 | [Email Verification](./05-auth-email-verification.md) | `/verify-email?token=` | Verify email |
| 06 | [Accept Invitation](./06-auth-accept-invite.md) | `/accept-invite?token=` | Join workspace |

### Onboarding (07)

| # | Screen | Route | Purpose |
|---|---|---|---|
| 07 | [Onboarding Flow](./07-onboarding.md) | `/onboarding` | First-time setup, connect email, sync pipeline |

### Core App (08-16)

| # | Screen | Route | Purpose |
|---|---|---|---|
| 08 | [Dashboard (Home)](./08-dashboard.md) | `/` | Daily brief + deals needing attention |
| 09 | [Pipeline](./09-pipeline.md) | `/pipeline` | Kanban deal board |
| 10 | [Deal Detail](./10-deal-detail.md) | `/deals/[id]` | Full context for one deal |
| 11 | [Inbox](./11-inbox.md) | `/inbox` | Aggregated conversations |
| 12 | [Contacts List](./12-contacts-list.md) | `/contacts` | People + companies browser |
| 13 | [Contact Detail](./13-contact-detail.md) | `/contacts/[id]` | Full history of one contact |
| 14 | [Proposals List](./14-proposals-list.md) | `/proposals` | All proposals overview |
| 15 | [New Proposal Flow](./15-new-proposal.md) | `/proposals/new` | Wizard: context → brief → AI gen |
| 16 | [Proposal Editor](./16-proposal-editor.md) | `/proposals/[id]` | Edit + send with e-sign |

### Settings (17-21)

| # | Screen | Route | Purpose |
|---|---|---|---|
| 17 | [Profile](./17-settings-profile.md) | `/settings/profile` | Personal account settings |
| 18 | [Workspace](./18-settings-workspace.md) | `/settings/workspace` | Workspace branding + defaults |
| 19 | [Team](./19-settings-team.md) | `/settings/team` | Invite + manage members (Team tier) |
| 20 | [Integrations](./20-settings-integrations.md) | `/settings/integrations` | Gmail / Calendar / Slack / Extension |
| 21 | [Billing](./21-settings-billing.md) | `/settings/billing` | Plan + usage + invoices (Dodo) |

### Public (22)

| # | Screen | Route | Purpose |
|---|---|---|---|
| 22 | [Public Proposal Viewer](./22-public-proposal-viewer.md) | `/p/[token]` | Customer-facing proposal + e-sign |

---

## Build Order (Recommended)

From locked spec, 7 sprints:

**Sprint 1 — Foundation (2-2.5 wks)**
- 01, 02, 03, 04, 05 (auth flow)
- 07 (onboarding shell)
- 08 (empty dashboard)
- 17, 18 (basic settings)
- Navigation structure

**Sprint 2 — Email + Pipeline (3 wks)**
- 20 (integrations, focus Gmail IMAP)
- 07 (complete onboarding with sync)
- 09 (pipeline kanban)
- 10 (deal detail)

**Sprint 3 — AI Workflows (2 wks)**
- 08 (dashboard AI brief + needs attention)
- AI follow-up drafting (in 11 inbox)

**Sprint 4 — Multi-channel (2 wks)**
- 11 (inbox aggregated view)
- 20 (Slack, Chrome extension)
- 12, 13 (contacts)

**Sprint 5 — Proposals (2-3 wks)**
- 14, 15, 16 (proposals flow)
- 22 (public viewer + e-sign)

**Sprint 6 — Team + Billing + Polish (2-3 wks)**
- 06 (accept invite)
- 19 (team management)
- 21 (billing)
- Voice memos + WebSocket polish

**Sprint 7 — Beta + Bug Fixes (2 wks)**
- Bug fixes from beta users
- Onboarding refinement
- Performance tuning

---

## Cross-Cutting Concerns

These apply to all screens — handle in shared layout / providers:

- **Auth wrapper**: protects authenticated routes, redirects to /login
- **Workspace context provider**: current workspace, available workspaces, switcher
- **WebSocket connection**: established once on app mount, multiplexed by subscriptions
- **Toast notifications**: global toast system for success/error feedback
- **Modal system**: shared modal infrastructure for all dialogs
- **Loading skeletons**: consistent skeleton component library
- **Error boundaries**: section-level error catching
- **Keyboard shortcuts**: global registry (J/K, /, Cmd+K command palette V2)
- **Mobile/PWA detection**: adaptive layouts
- **Permission guards**: role-based UI elements (Owner vs Member)
- **Tier gates**: feature flags by subscription tier
- **Audit logging**: client triggers, server records for sensitive actions

---

## Shared Components

Built once, used across screens:

- **Navigation Sidebar** — collapsible side nav (Linear-style)
- **Top Bar** — workspace switcher + notifications + user menu
- **Deal Card** — used in pipeline, dashboard, deal lists
- **Contact Card / Avatar** — used across deals, inbox, proposals
- **AI Draft Modal** — used in deals, inbox, proposals
- **Activity Timeline Item** — used in deals, contacts
- **Channel Icon** — used everywhere conversations are referenced
- **Status Badge** — proposals, deals, integrations
- **Empty State Block** — consistent across all empty states
- **Search Input** — debounced, used in all list views
- **Filter Dropdown** — multi-select pattern reused
- **Bulk Actions Toolbar** — appears on selection in lists
- **Confirmation Modal** — destructive actions
- **Toast** — feedback notifications

---

## Tech Stack Reference

From locked spec (`saas-locked-spec.md`):

- **Frontend**: Next.js + Tailwind on Vercel
- **Backend**: AWS Lambda + API Gateway, Node.js, DynamoDB single-table, EventBridge
- **WebSocket**: API Gateway WebSocket APIs
- **Auth**: Custom JWT (argon2id, 15min access + 30day refresh)
- **PDF**: @react-pdf/renderer
- **AI**: Anthropic API direct (Haiku for classification, Sonnet 4.5 for content)
- **Voice**: Deepgram
- **Payments**: Dodo Payments (subscriptions + seat add-ons + LTD)
- **Email**: AWS SES (platform-sent) + nodemailer/Gmail API (user-sent)
- **IMAP**: imapflow library with EventBridge polling

---

## How to Use This Folder

When implementing with Claude CLI:

1. Reference the screen number + name for context
2. Each file is self-contained — read it before starting that screen
3. Cross-references (e.g., "see Screen 14") link to related screens
4. API endpoints listed are the contract for backend implementation
5. Sections are buildable units — implement one section at a time

When asking Claude CLI to build a screen:

```
"Build Screen 08 (Dashboard) using the spec at screens/08-dashboard.md.
Focus on Section 1 (Greeting + AI Daily Brief) first."
```

---

*22 screens, ~6,000 lines of specifications. Ready for build.*
