# Salesler

**An AI-native sales OS for founder-led sellers.**

CRMs are built for sales teams. Salesler is built for solo founders, indie SaaS
owners, freelancers and small teams (1–5 people) who do their own B2B selling.
It replaces the patchwork of Notion, ChatGPT, Apollo, PandaDoc and spreadsheets
with one workspace that builds the pipeline for you, drafts follow-ups, writes
proposals and tells you what's slipping.

## What it does

**Pipeline that builds itself**
- Connects to Gmail and Google Calendar and auto-creates deals and contacts from
  real conversations.
- AI email classification separates sales threads from noise.
- Kanban and list pipeline views, custom stages, and a deal timeline with every
  email, meeting, note and voice memo.
- Aggregated inbox across channels, plus a Chrome extension that captures
  LinkedIn and X (Twitter) DMs.

**AI that does the busywork**
- **Daily brief:** what changed overnight and what needs you today.
- **Needs-attention ranking:** deals that are going cold, surfaced before they slip.
- **Follow-up drafts** in your own brand voice, tuned from your writing samples.
- **Proposal generation** from deal context, with a rich proposal editor and templates.
- **Voice memos:** speak after a call; Salesler transcribes it and updates the deal.
- **Smart reminders** for follow-ups and next steps.

**Close the deal**
- Public proposal links with view tracking and e-signature.
- PDF export of proposals.

**Workspace and platform**
- Email/password authentication with verification, guided onboarding and workspace settings.
- Team management with roles and invites.
- Slack integration, in-app and web-push notifications, realtime updates over WebSocket.
- Installable PWA for mobile.
- Audit logging, search and filters, and a superadmin portal.
- Subscription billing through Dodo Payments (Free, Solo, Pro and Team tiers).

## Architecture

```
salesler/
├── frontend/          # Next.js web app (PWA) — hosted on AWS Amplify
├── backend/           # Express API + workers on AWS Lambda — deployed with Serverless Framework
├── chrome-extension/  # Manifest V3 extension — LinkedIn / X DM capture
├── docs/              # Product spec, feature specs, screen specs, plans and audits
├── skills/            # Implementation blueprints used by AI coding agents
└── .github/workflows/ # Backend deploy + frontend type-check/lint (currently disabled)
```

The backend runs as a set of Lambda functions:

| Function | Trigger | Role |
| --- | --- | --- |
| `api` | HTTP API | Express REST API |
| `aiWorker` | EventBridge | Daily briefs, drafts, proposals, classification |
| `emailWorker` | Every 2 min + EventBridge | Gmail sync and processing |
| `calendarWorker` | Every 15 min | Google Calendar sync |
| `wsConnect` / `wsDisconnect` / `wsDefault` | WebSocket API | Realtime connections |
| `wsBroadcaster` | EventBridge | Pushes realtime events to clients |
| `scheduled` | Schedule | Reminders and periodic jobs |

Data lives in a single-table DynamoDB design. Sensitive integration tokens are
encrypted at rest with AES-256.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | Next.js 15, React 19, TypeScript, Tailwind CSS 4, Redux Toolkit, next-intl, `@react-pdf/renderer`, Zod |
| Backend | Node.js 20, Express, TypeScript, Zod, Serverless Framework 3 (esbuild) |
| AWS | Lambda, API Gateway (HTTP + WebSocket), DynamoDB, EventBridge, SES, S3, Amplify |
| AI | Anthropic Claude (primary), DeepSeek via the OpenAI-compatible SDK, Deepgram (speech-to-text) |
| Integrations | Gmail and Google Calendar (OAuth), Slack, Dodo Payments, Web Push (VAPID) |
| Chrome extension | Manifest V3, TypeScript, esbuild |
| Testing and quality | Vitest, ESLint, Prettier, strict TypeScript |

## Getting started

Requires Node.js 20 or later.

```bash
# Backend (local Express server)
cd backend
npm install
cp <your-env-file> .env      # see "Configuration" below
npm run create-table:dev     # create the dev DynamoDB table
npm run dev

# Frontend
cd frontend
npm install
# create .env.local with NEXT_PUBLIC_* values
npm run dev                  # http://localhost:3000

# Chrome extension
cd chrome-extension
npm install
npm run build                # load chrome-extension/dist as an unpacked extension
```

### Configuration

Secrets are **never** committed. `.env`, `.env.*` and key files are git-ignored.
Locally they live in `backend/.env` and `frontend/.env.local`; in CI they are
GitHub Actions secrets. See [`SECRETS_CHECKLIST.md`](SECRETS_CHECKLIST.md) for the
full list of names. Key groups:

- **AWS:** `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `MAIN_TABLE`, `EVENT_BUS_NAME`, `S3_BUCKET`
- **Auth and crypto:** `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `MASTER_ENCRYPTION_KEY`
- **AI:** `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, `DEEPGRAM_API_KEY`
- **Integrations:** `GOOGLE_OAUTH_CLIENT_ID/SECRET`, `SLACK_CLIENT_ID/SECRET`, `SLACK_SIGNING_SECRET`, `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`
- **Push:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`

### Useful scripts

| Where | Command | Purpose |
| --- | --- | --- |
| backend | `npm run build` | Type-check |
| backend | `npm run lint` / `npm run format:check` | Lint and formatting |
| backend | `npm run deploy:dev` / `deploy:prod` | Deploy with Serverless |
| frontend | `npm run build` / `npm run lint` | Production build and lint |
| chrome-extension | `npm run typecheck` | Type-check |

## Deployment

Automatic deploys on push are **turned off**. Both GitHub Actions workflows are
disabled and the Amplify webhook is inactive. To deploy:

- **Backend:** run `npm run deploy:prod` from `backend/`, or re-enable the
  *Deploy Backend* workflow (it triggers on pushes to `main` touching `backend/`).
- **Frontend:** start a build manually in the AWS Amplify console.

## Documentation

- [`docs/saas-locked-spec.md`](docs/saas-locked-spec.md): the locked v1 product spec
- [`docs/PLAN.md`](docs/PLAN.md): the master implementation roadmap
- [`docs/features/`](docs/features): one spec per feature
- [`docs/screens/`](docs/screens): one spec per screen
- [`skills/`](skills): implementation blueprints for AI coding agents

## Branches

`main` is the only branch and holds the latest code.
