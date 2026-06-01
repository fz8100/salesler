# Implementation Plan — Sales OS

**This file is the master implementation roadmap.** Claude CLI must read this file at the start of every coding session to know where to start, what to build next, and which specs/skills to reference.

---

## How to Use This File

### Every session

1. Open `PLAN.md` (this file)
2. Find the **next unchecked sprint** in the Status Tracker below
3. Read that sprint's "Skills to read" list — read ALL listed skills in full before writing code
4. Read that sprint's "Specs to read" list — read all listed feature/screen specs in full
5. Work through tasks in order
6. Check off tasks as you complete them
7. Run the **Sprint Exit Checklist** before marking the sprint done
8. Mark sprint complete in Status Tracker

### Standard session opener for Claude CLI

> "Read `docs/PLAN.md`. Identify the next unchecked sprint. Read all required skills and specs for that sprint. Confirm the plan with me before writing any code."

Force the read before any work begins.

### Standard task-level prompt

> "We're on Sprint N, Task N.X. You should already have read `skills/project-conventions/SKILL.md`, `skills/code-quality-standards/SKILL.md`, plus the sprint-specific skills and feature specs. Build the task. Stop and confirm if any decision in the spec is ambiguous."

### Why this matters

The skills encode the _how_ (Express on Lambda, single-table DDB, AES-256-GCM, file naming, semantic HTML). The feature specs encode the _what_ (pricing, fields, acceptance criteria). This file sequences both so Claude CLI never works without context.

### Forbidden shortcuts

- ❌ "Just build the login form" — no. Read auth-implementation skill, read feature 01, then build.
- ❌ "Skip the workspace isolation test, we'll add it later" — no. Test in-sprint or not done.
- ❌ "Use Stripe/Clerk/Vercel because it's faster" — no. The stack is locked in `skills/project-conventions/SKILL.md`.

---

## Repository Layout (expected by the end of Sprint 2)

```
your-repo/
├── frontend/                       # Next.js, deployed to Amplify
├── backend/                        # Express on Lambda (6 functions)
├── chrome-extension/               # Manifest V3 (added Sprint 24)
├── docs/                           # Specs (this folder)
│   ├── PLAN.md                     # ← you are here
│   ├── saas-locked-spec.md
│   ├── app-structure.md
│   ├── features.md
│   ├── features/                   # 30 feature specs (+ template, + 31 deferred)
│   └── screens/                    # 22 screen specs
├── skills/                         # 10 Claude skill folders + README
└── .github/workflows/              # CI + deploy
```

When working locally, paths in this file are relative to repo root.

---

## Status Tracker

Check off as you complete. Update the "Currently on" pointer.

**Currently on:** Sprint 21

- [x] **Sprint 0** — Repo Init & AWS Resources
- [x] **Sprint 1** — Backend Infrastructure (lib/, Express skeleton, deploy pipeline)
- [x] **Sprint 2** — Frontend Infrastructure (Next.js, Amplify, PWA scaffolding, Typography)
- [x] **Sprint 2.5** — Design System Lock-in (fonts, colors, tokens, north-star components)
- [x] **Sprint 3** — Authentication (Feature 01)
- [x] **Sprint 4** — Workspaces + Team + Invites (Features 03, 24)
- [x] **Sprint 5** — Onboarding (Feature 02)
- [x] **Sprint 6** — Contacts CRM (Feature 14)
- [x] **Sprint 7** — Deals + Pipeline (Features 07, 08, 09)
- [x] **Sprint 8** — Gmail Integration (Feature 04)
- [x] **Sprint 9** — Aggregated Inbox (Feature 13)
- [x] **Sprint 10** — Real-time WebSocket (Feature 27)
- [x] **Sprint 11** — Email Classification + Auto Pipeline (Features 06, 10)
- [x] **Sprint 12** — AI Proposals (Features 18, 19, 20)
- [x] **Sprint 13** — AI Follow-up Drafts (Feature 17)
- [x] **Sprint 14** — Voice Memos (Feature 21)
- [x] **Sprint 15** — Daily Brief + Needs-Attention + Smart Reminders (Features 15, 16, 22)
- [x] **Sprint 16** — Brand Voice Tuning (Feature 23)
- [x] **Sprint 17** — Calendar Integration (Feature 05)
- [x] **Sprint 18** — Slack Integration (Feature 11)
- [x] **Sprint 19** — Notifications (Feature 26)
- [x] **Sprint 20** — Billing & Subscriptions (Feature 25) - refer dodopayments implmentation in my other saas - C:\Saas\opsler
- [ ] **Sprint 21** — Search & Filters (Feature 30)
- [ ] **Sprint 22** — Audit Logging (Feature 29)
- [ ] **Sprint 23** — Dashboard (Screen 08)
- [ ] **Sprint 24** — Chrome Extension (Feature 12)
- [ ] **Sprint 25** — PWA & Mobile Polish (Feature 28)
- [ ] **Sprint 26** — Superadmin Portal (Feature 31 — spec to be written)
- [ ] **Sprint 27** — Testing & QA Pass (all features)
- [ ] **Sprint 28** — Launch Prep

---

## Sprint 0 — Repo Init & AWS Resources

**Goal:** One-time foundational setup. AWS resources provisioned, repo skeleton in place, secrets generated.

**Estimated effort:** Half day to full day

**Skills to read first:**

- `skills/project-conventions/SKILL.md` (mandatory — every sprint)
- `skills/code-quality-standards/SKILL.md` (mandatory — every sprint)

**Specs to read:**

- `docs/saas-locked-spec.md` — the entire locked spec, top to bottom
- `docs/app-structure.md` — overall app shape

**Tasks:**

### 0.1 — Repo skeleton

- Create git repo
- Create top-level folders: `frontend/`, `backend/`, `docs/`, `skills/`, `.github/workflows/`
- Copy `docs/` (this folder) and `skills/` (the 10 skills + README) into the repo
- Add root-level `.gitignore` (Node, .env files, .DS_Store, build outputs)
- Add `README.md` at repo root (short — points to `docs/PLAN.md`)
- Initial commit: `chore: repo skeleton`

### 0.2 — AWS account setup

- Create AWS account (if not yet); set up MFA on root
- Create IAM user `sales-os-deploy` with programmatic access; attach policies (DDB, Lambda, API Gateway, EventBridge, SES, CloudWatch, IAM)
- Save access key + secret as GitHub Actions secrets: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
- Pick region (recommended `us-east-1`)

### 0.3 — Generate cryptographic secrets

Run locally, save outputs as GitHub Actions secrets:

```bash
# JWT signing keypair (ES256)
openssl ecparam -name prime256v1 -genkey -noout -out jwt-private.pem
openssl ec -in jwt-private.pem -pubout -out jwt-public.pem
# Save contents of each as: JWT_PRIVATE_KEY, JWT_PUBLIC_KEY

# Master encryption key (AES-256)
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
# Save as: MASTER_ENCRYPTION_KEY

# VAPID keys for Web Push
npx web-push generate-vapid-keys
# Save as: VAPID_PUBLIC_KEY (also NEXT_PUBLIC_VAPID_PUBLIC_KEY for frontend), VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:you@domain)
```

### 0.4 — Domain & DNS

- Buy domain (Cloudflare or Route 53)
- Plan subdomains: `app.<domain>` (frontend, Amplify), `api.<domain>` (backend, API Gateway), `ws.<domain>` (WebSocket)
- For now, just register; cert setup happens in deploy sprints

### 0.5 — Third-party accounts

Create accounts and save API keys as GitHub Actions secrets:

- **Anthropic** → `ANTHROPIC_API_KEY`
- **Dodo Payments** → `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`
- **Deepgram** → `DEEPGRAM_API_KEY`
- **Google Cloud Console** (for OAuth + Calendar) → defer until Sprint 17, just note the steps
- **Slack** (for webhook + slash commands) → defer until Sprint 18

### 0.6 — Superadmin user ID

- Decide your superadmin email
- After Sprint 3 (auth) is built, sign up that email, get its `userId`
- Add to GitHub Actions secret `SUPERADMIN_USER_IDS` (comma-separated for multiple)

**Sprint exit checklist:**

- [x] Repo created with folders + docs + skills committed
- [x] AWS account active, deploy IAM user created
- [x] All 5 secret groups saved as GitHub Actions secrets (JWT keypair, master key, VAPID, 3 service keys, AWS creds)
- [ ] Domain registered

---

## Sprint 1 — Backend Infrastructure

**Goal:** `backend/` is structured, `lib/` utilities exist, Express skeleton runs locally, can deploy to AWS via GitHub Actions, DDB table exists, health check responds.

**Estimated effort:** 2-3 days

**Skills to read first:**

- `skills/project-conventions/SKILL.md`
- `skills/code-quality-standards/SKILL.md`
- `skills/building-backend/SKILL.md`
- `skills/dynamodb-modeling/SKILL.md`

**Specs to read:**

- `docs/saas-locked-spec.md` (sections: Stack, Multi-tenancy, IDs/Money/Dates)

**Tasks:**

### 1.1 — Backend package + tooling

- `cd backend && npm init -y`
- Install runtime deps: `express`, `serverless-http`, `helmet`, `cors`, `cookie-parser`, `zod`, `ulid`, `argon2`, `jsonwebtoken`, `@aws-sdk/client-dynamodb`, `@aws-sdk/lib-dynamodb`, `@aws-sdk/client-eventbridge`, `@aws-sdk/client-sesv2`, `@aws-sdk/client-apigatewaymanagementapi`
- Install dev deps: `typescript`, `tsx`, `esbuild`, `serverless`, `serverless-esbuild`, `serverless-offline`, `vitest`, `@types/express`, `@types/node`, `@types/cors`, `@types/cookie-parser`, `@types/jsonwebtoken`, `eslint`, `@typescript-eslint/*`, `prettier`, `husky`, `lint-staged`
- `tsconfig.json` — strict mode, exact config in `skills/code-quality-standards/SKILL.md`
- `.eslintrc.json` — config in `skills/code-quality-standards/SKILL.md`
- `.prettierrc`
- Husky pre-commit hook

### 1.2 — Build `backend/src/lib/`

Build these files in this order (each <300 lines):

- `lib/env.ts` — Zod-validated env. Schema in `skills/building-backend/SKILL.md`
- `lib/logger.ts` — Structured logger with masking. Full code in `skills/building-backend/SKILL.md`
- `lib/errors.ts` — `AppError` + subclasses. Full code in `skills/building-backend/SKILL.md`
- `lib/response.ts` — `ok`, `created`, `noContent`, `error` helpers. Full code in `skills/building-backend/SKILL.md`
- `lib/crypto.ts` — AES-256-GCM `encrypt`/`decrypt`. Full code in `skills/building-backend/SKILL.md`
- `lib/jwt.ts` — `signAccessToken`, `verifyJwt`. Full code in `skills/auth-implementation/SKILL.md`
- `lib/ddb.ts` — DocumentClient + `stripDdbFields` + cursor helpers. Code in `skills/building-backend/SKILL.md` + `skills/dynamodb-modeling/SKILL.md`
- `lib/eventbridge.ts` — `publishEvent`. Code in `skills/building-backend/SKILL.md`
- `lib/retry.ts` — `withRetry`. Code in `skills/integrations/SKILL.md`

### 1.3 — Build `backend/src/lambdas/api/`

- `app.ts` — Express app factory with helmet, cors, json, requestLogger, errorHandler. Code in `skills/building-backend/SKILL.md`
- `index.ts` — serverless-http wrapper
- `middleware/authenticate.ts` — JWT extraction → req.auth. Code in `skills/building-backend/SKILL.md`
- `middleware/errorHandler.ts` — handles `AppError`, `ZodError`, unknown. Code in `skills/building-backend/SKILL.md`
- `middleware/requestLogger.ts` — request/response log line. Code in `skills/building-backend/SKILL.md`
- `routes/health.routes.ts` — `GET /health` → `{ status: 'ok' }`

### 1.4 — DDB table creation

- Create a script `backend/scripts/create-table.ts` that creates the single table
- Table name: `<app>-main-<stage>` (e.g., `sales-os-main-dev`)
- PK + SK strings, 10 GSIs (GSI1-GSI10 with PK+SK strings each), TTL attribute `expiresAt`, Streams enabled (NEW_AND_OLD_IMAGES), PAY_PER_REQUEST billing
- Reference: `skills/dynamodb-modeling/SKILL.md` — GSI Allocation section
- Run script for `dev` stage; verify in AWS console

### 1.5 — Serverless config (minimal)

- `backend/serverless.yml` — start with just the `api` Lambda. Full 6-Lambda config in `skills/building-backend/SKILL.md`; add other Lambdas progressively as sprints need them
- `package.json` scripts: `dev`, `build`, `deploy:dev`, `deploy:prod`, `typecheck`, `lint`, `test`

### 1.6 — GitHub Actions deploy workflow

- `.github/workflows/deploy-backend.yml` — exact YAML in `skills/building-backend/SKILL.md`
- Triggers on push to `main` if `backend/**` changed
- Injects all GH secrets into Lambda env vars
- Test deploy to `dev` stage manually first

### 1.7 — Smoke test

- Deploy `dev` stage
- `curl https://api-dev.<domain>/health` → `{ success: true, data: { status: 'ok' } }`
- Check CloudWatch logs — verify masking is working (post a fake "password" payload locally and confirm `[REDACTED]` in log output)

**Sprint exit checklist:**

- [x] `backend/` builds with `tsc --noEmit` (no errors)
- [x] `npm run lint` passes
- [x] All `lib/` files ≤300 lines, strict TS, no `any`
- [x] DDB table exists in AWS with 10 GSIs + Streams enabled
- [x] `dev` Lambda deployed; `/health` returns 200
- [ ] CloudWatch shows structured log lines with sensitive fields masked
- [x] Conventional commit: `feat(backend): infrastructure foundation`

---

## Sprint 2 — Frontend Infrastructure

**Goal:** `frontend/` is structured, Next.js runs locally, Amplify deploys it, PWA manifest + service worker work, Typography component exists, API client + auth client + env.ts wired.

**Estimated effort:** 2-3 days

**Skills to read first:**

- `skills/project-conventions/SKILL.md`
- `skills/code-quality-standards/SKILL.md`
- `skills/building-frontend/SKILL.md`

**Specs to read:**

- `docs/saas-locked-spec.md`
- `docs/features/28-pwa-mobile.md` (PWA baseline requirements)

**Tasks:**

### 2.1 — Next.js scaffold

- `npx create-next-app@latest frontend` — TypeScript, App Router, Tailwind, ESLint, src/ directory
- Install runtime deps: `swr`, `react-hook-form`, `@hookform/resolvers`, `zod`, `next-pwa`, `clsx`, `tailwind-merge`, `lucide-react`, `date-fns`, `date-fns-tz`, `sonner`
- Install dev deps: `vitest`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `prettier`, plus types
- Apply `tsconfig.json` strict config from `skills/code-quality-standards/SKILL.md`
- Apply `.eslintrc.json` from `skills/code-quality-standards/SKILL.md`

### 2.2 — Core utilities

- `frontend/src/lib/env.ts` — Zod env (see `skills/building-frontend/SKILL.md`)
- `frontend/src/lib/logger.ts` — FE logger with Amplify toggle (see `skills/building-frontend/SKILL.md`)
- `frontend/src/lib/cn.ts` — `clsx` + `tailwind-merge` combo
- `frontend/src/lib/authClient.ts` — in-memory token storage + refreshAccessToken (see `skills/auth-implementation/SKILL.md`)
- `frontend/src/lib/apiClient.ts` — fetch wrapper with auto-refresh on 401 (see `skills/building-frontend/SKILL.md`)

### 2.3 — Typography + base components

- `frontend/src/components/Typography.tsx` — full component from `skills/code-quality-standards/SKILL.md`
- Verify variants render correctly with a temp test page

### 2.4 — Layouts (placeholders for now)

- `frontend/src/app/layout.tsx` — root layout (fonts, manifest link, theme color)
- `frontend/src/app/page.tsx` — landing → redirect to `/login` if not signed in, `/dashboard` if signed in
- `frontend/src/app/(auth)/layout.tsx` — public layout (centered card)
- `frontend/src/app/(app)/layout.tsx` — authenticated app layout (sidebar + topbar placeholders)
- `frontend/src/app/(admin)/layout.tsx` — admin layout (verifies `isSuperAdmin`)
- All using semantic HTML + Typography (no raw `<div>` for text)

### 2.5 — PWA setup

- `frontend/next.config.js` — wrap with `next-pwa` (config in `skills/building-frontend/SKILL.md`)
- `frontend/src/app/manifest.ts` — web app manifest (config in `skills/building-frontend/SKILL.md`)
- `frontend/public/icons/` — generate 192, 512, maskable-192, maskable-512 icons (use a temporary logo SVG → PNG via online tool or `sharp`)
- `frontend/src/app/offline.tsx` — offline fallback page
- `frontend/src/components/InstallPrompt.tsx` — install prompt UI

### 2.6 — Amplify deployment

- Create Amplify app in AWS console; point at the GitHub repo, `frontend/` subfolder
- `frontend/amplify.yml` from `skills/building-frontend/SKILL.md`
- Set env vars per branch in Amplify console:
  - `NEXT_PUBLIC_API_URL`
  - `NEXT_PUBLIC_WS_URL`
  - `NEXT_PUBLIC_APP_URL`
  - `NEXT_PUBLIC_FE_LOGS_ENABLED` (`true` for dev/staging, `false` for prod)
  - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- Push to `main` → Amplify builds & deploys
- Verify at the Amplify URL: landing loads, no console errors, manifest fetched, service worker registered

### 2.7 — Smoke test

- Open Amplify URL in mobile browser
- Install as PWA (Add to Home Screen)
- Launch from icon — verify standalone mode
- Disable network → reload → offline fallback shows

**Sprint exit checklist:**

- [x] Next.js builds without errors
- [x] All TS strict, no `any`, no files >300 lines
- [x] Typography is used everywhere text appears (verify in components)
- [x] PWA installable, offline fallback works, manifest valid (Lighthouse PWA score ≥90)
- [x] Amplify deploy succeeds, env vars wired
- [x] Conventional commit: `feat(frontend): infrastructure foundation`

---

## Sprint 2.5 — Design System Lock-in

**Goal:** Before any user-facing UI is built, lock the visual language. Font, color palette, spacing scale, radius, shadow scale, and 3 north-star components committed. From this point on, every screen Claude CLI generates is checked against these tokens — if it doesn't use them, it's rejected.

**Why this exists:** Without locked tokens, every screen drifts toward whatever Tailwind defaults Claude is feeling that day. By Sprint 12 you'd have 14 different shades of grey, 5 button styles, and inconsistent radii. Lock once; reference forever.

**Estimated effort:** 1-2 days

**Skills to read first:**

- `skills/project-conventions/SKILL.md`
- `skills/code-quality-standards/SKILL.md` (Typography component section especially)
- `skills/building-frontend/SKILL.md`

**Specs to read:**

- `docs/app-structure.md`

**Locked decisions (do NOT change these without re-reading this section):**

| Token                              | Value                                                                         | Notes                                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Font family                        | **Poppins only**                                                              | Weights 400, 500, 600, 700                                                             |
| Primary accent                     | **Emerald 500** (`#10b981`)                                                   | "Deal closed" — money-positive, forward motion                                         |
| Primary accent hover               | Emerald 600 (`#059669`)                                                       |                                                                                        |
| Primary accent active              | Emerald 700 (`#047857`)                                                       |                                                                                        |
| Neutrals                           | Tailwind slate scale                                                          | 50, 100, 200, 300, 500, 700, 900                                                       |
| Background                         | `#ffffff` (light) / Slate 950 (`#020617`) dark mode (defer dark mode to v1.5) |                                                                                        |
| Surface                            | `#ffffff` ambient / Slate 50 (`#f8fafc`) raised                               |                                                                                        |
| Border                             | Slate 200 (`#e2e8f0`)                                                         |                                                                                        |
| Error                              | Red 500 (`#ef4444`)                                                           |                                                                                        |
| Warning                            | Amber 500 (`#f59e0b`)                                                         |                                                                                        |
| Info                               | Sky 500 (`#0ea5e9`)                                                           |                                                                                        |
| Success                            | Emerald 500 (`#10b981`)                                                       | Same as accent — sales OS is a success-positive product                                |
| Radius — buttons/inputs            | `0.5rem` (8px)                                                                |                                                                                        |
| Radius — cards                     | `0.75rem` (12px)                                                              |                                                                                        |
| Radius — modals                    | `1rem` (16px)                                                                 |                                                                                        |
| Radius — pills/badges              | `9999px` (full)                                                               |                                                                                        |
| Shadow — ambient (cards at rest)   | `0 1px 2px 0 rgb(0 0 0 / 0.04)`                                               | Subtler than Tailwind default                                                          |
| Shadow — raised (hover, dropdowns) | `0 4px 8px -2px rgb(0 0 0 / 0.08)`                                            |                                                                                        |
| Shadow — overlay (modals)          | `0 20px 40px -8px rgb(0 0 0 / 0.16)`                                          |                                                                                        |
| Spacing scale                      | Tailwind default (4px base unit)                                              |                                                                                        |
| Container max-width                | `max-w-7xl` (1280px) for app, `max-w-2xl` (672px) for forms                   |                                                                                        |
| Density                            | Moderate-to-high — sales OS is power-user tool, daily driver                  | Use Tailwind's compact spacing (`gap-2`, `gap-3`, `gap-4`) rather than `gap-6`/`gap-8` |

**Visual tone:**

- Modern, professional, sharp — not friendly/playful
- Reference inspiration: Linear, Cron, Attio, Pylon
- Avoid: gradients (except subtle ones on charts), neumorphism, glassmorphism, heavy shadows, rounded everything, emoji accents
- Embrace: high information density, thin borders over heavy shadows, monochrome icons (lucide), generous line-height (1.5+) on body text, semantic color use only

**Tasks:**

### 2.5.1 — Tailwind config

`frontend/tailwind.config.js`:

```javascript
import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-poppins)', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        // Emerald accent
        accent: {
          50:  '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34d399',
          500: '#10b981',  // Primary
          600: '#059669',  // Hover
          700: '#047857',  // Active
          800: '#065f46',
          900: '#064e3b',
        },
      },
      borderRadius: {
        DEFAULT: '0.5rem',     // buttons, inputs
        card:    '0.75rem',    // cards
        modal:   '1rem',       // modals
      },
      boxShadow: {
        ambient:  '0 1px 2px 0 rgb(0 0 0 / 0.04)',
        raised:   '0 4px 8px -2px rgb(0 0 0 / 0.08)',
        overlay:  '0 20px 40px -8px rgb(0 0 0 / 0.16)',
      },
      fontSize: {
        // Override defaults to tighten line-height for UI
        xs:   ['0.75rem',  { lineHeight: '1rem',    letterSpacing: '0' }],
        sm:   ['0.875rem', { lineHeight: '1.25rem', letterSpacing: '0' }],
        base: ['1rem',     { lineHeight: '1.5rem',  letterSpacing: '0' }],
        lg:   ['1.125rem', { lineHeight: '1.75rem', letterSpacing: '-0.01em' }],
        xl:   ['1.25rem',  { lineHeight: '1.75rem', letterSpacing: '-0.01em' }],
        '2xl': ['1.5rem',  { lineHeight: '2rem',    letterSpacing: '-0.02em' }],
        '3xl': ['1.875rem',{ lineHeight: '2.25rem', letterSpacing: '-0.02em' }],
        '4xl': ['2.25rem', { lineHeight: '2.5rem',  letterSpacing: '-0.03em' }],
        '5xl': ['3rem',    { lineHeight: '1',       letterSpacing: '-0.03em' }],
      },
    },
  },
  plugins: [],
};

export default config;
```

### 2.5.2 — Font loading (Next.js)

`frontend/src/app/layout.tsx`:

```typescript
import { Poppins } from 'next/font/google';
import './globals.css';

const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-poppins',
  display: 'swap',
});

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={poppins.variable}>
      <body className="font-sans antialiased text-slate-900 bg-white">
        {children}
      </body>
    </html>
  );
}
```

### 2.5.3 — Typography component (final version)

Update `frontend/src/components/Typography.tsx` with the locked variants. From `skills/code-quality-standards/SKILL.md`, but with the tightened type scale:

```typescript
const variantClasses: Record<Variant, string> = {
  displayXl: "text-5xl font-bold tracking-tight",
  displayLg: "text-4xl font-bold tracking-tight",
  displayMd: "text-3xl font-semibold tracking-tight",
  h1: "text-2xl font-semibold tracking-tight",
  h2: "text-xl font-semibold tracking-tight",
  h3: "text-lg font-semibold",
  h4: "text-base font-semibold",
  h5: "text-sm font-semibold",
  h6: "text-xs font-semibold uppercase tracking-wider text-slate-500",
  bodyLg: "text-lg leading-relaxed",
  bodyMd: "text-base leading-relaxed",
  bodySm: "text-sm leading-relaxed",
  bodyXs: "text-xs leading-relaxed",
  caption: "text-xs text-slate-500",
  overline: "text-xs uppercase tracking-wider font-medium text-slate-500",
  label: "text-sm font-medium text-slate-700",
  code: "font-mono text-sm bg-slate-100 px-1.5 py-0.5 rounded",
};
```

### 2.5.4 — Global CSS

`frontend/src/app/globals.css`:

```css
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  html {
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: optimizeLegibility;
  }

  body {
    font-feature-settings: "cv02", "cv03", "cv04", "cv11", "ss01";
  }

  /* Tabular numbers for any element with .tabular-nums */
  .tabular-nums {
    font-variant-numeric: tabular-nums;
  }

  /* Focus ring — accent emerald, not default blue */
  *:focus-visible {
    outline: 2px solid theme("colors.accent.500");
    outline-offset: 2px;
    border-radius: theme("borderRadius.DEFAULT");
  }
}
```

### 2.5.5 — Three North-Star Components

Build these three reference components. Every future component compares itself to these. Each file <300 lines.

**Component 1: `Card.tsx`** — the foundational surface

```typescript
// frontend/src/components/Card.tsx
import { cn } from '@/lib/cn';
import { type HTMLAttributes, type ElementType } from 'react';

interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: 'ambient' | 'raised' | 'flat';
  as?: ElementType;
}

export default function Card({ variant = 'ambient', as: Element = 'section', className, ...rest }: CardProps) {
  return (
    <Element
      className={cn(
        'bg-white rounded-card border border-slate-200',
        variant === 'ambient' && 'shadow-ambient',
        variant === 'raised'  && 'shadow-raised',
        variant === 'flat'    && 'shadow-none',
        className
      )}
      {...rest}
    />
  );
}
```

Usage example: every card on the dashboard uses this. No inline `bg-white shadow-sm border rounded-lg` strings anywhere.

**Component 2: `Button.tsx`** — the action primitive

```typescript
// frontend/src/components/Button.tsx
import { cn } from '@/lib/cn';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, iconLeft, iconRight, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium rounded transition-colors',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        'focus-visible:outline-2 focus-visible:outline-accent-500 focus-visible:outline-offset-2',
        // Variants
        variant === 'primary' && 'bg-accent-500 text-white hover:bg-accent-600 active:bg-accent-700',
        variant === 'secondary' && 'bg-white text-slate-900 border border-slate-300 hover:bg-slate-50 active:bg-slate-100',
        variant === 'ghost' && 'text-slate-700 hover:bg-slate-100 active:bg-slate-200',
        variant === 'danger' && 'bg-red-500 text-white hover:bg-red-600 active:bg-red-700',
        // Sizes
        size === 'sm' && 'h-8 px-3 text-sm',
        size === 'md' && 'h-10 px-4 text-sm',
        size === 'lg' && 'h-12 px-5 text-base',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size={size} /> : iconLeft}
      {children}
      {!loading && iconRight}
    </button>
  );
});

export default Button;

function Spinner({ size }: { size: 'sm' | 'md' | 'lg' }) {
  const cls = size === 'sm' ? 'h-3.5 w-3.5' : size === 'md' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <svg className={cn(cls, 'animate-spin')} viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
```

Usage: every clickable action uses this. No raw `<button className="bg-green...">` anywhere.

**Component 3: `Input.tsx`** — the form primitive

```typescript
// frontend/src/components/Input.tsx
import { cn } from '@/lib/cn';
import { forwardRef, type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { error, className, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        'w-full h-10 px-3 text-sm bg-white text-slate-900 placeholder-slate-400',
        'border rounded transition-colors',
        'focus:outline-none focus:ring-2 focus:ring-accent-500/20 focus:border-accent-500',
        'disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed',
        error ? 'border-red-400 focus:ring-red-500/20 focus:border-red-500' : 'border-slate-300',
        className,
      )}
      {...rest}
    />
  );
});

export default Input;
```

Usage: every text/email/password input uses this. Always paired with `<Typography as="label" variant="label">` from the auth screens onward.

### 2.5.6 — Component reference page

Build `frontend/src/app/_design/page.tsx` (private dev route — gated behind `STAGE !== 'prod'`).

Show every Typography variant, every Button variant + size + state, every Input state, the Card variants, the color palette swatches, the radius scale, the shadow scale. This page is the visual contract.

When Claude CLI builds a new screen, the verification prompt becomes:

> "Open `/\_design` in a browser. Compare your new screen visually. Does it use only these primitives? Does it match the spacing scale? If not, fix it."

### 2.5.7 — Lock the design tokens

Create `frontend/src/lib/designTokens.ts` so non-Tailwind code (e.g., chart configs, SVG fills, inline styles where unavoidable) can reference the same values:

```typescript
// frontend/src/lib/designTokens.ts
export const COLORS = {
  accent: {
    50: "#ecfdf5",
    500: "#10b981",
    600: "#059669",
    700: "#047857",
  },
  slate: {
    50: "#f8fafc",
    100: "#f1f5f9",
    200: "#e2e8f0",
    500: "#64748b",
    700: "#334155",
    900: "#0f172a",
  },
  red: { 500: "#ef4444" },
  amber: { 500: "#f59e0b" },
  sky: { 500: "#0ea5e9" },
} as const;

export const RADIUS = {
  default: "0.5rem",
  card: "0.75rem",
  modal: "1rem",
  full: "9999px",
} as const;
```

### 2.5.8 — Add a visual lint rule

ESLint rule to fail any inline color hex codes in `.tsx` files outside `designTokens.ts`:

```json
{
  "rules": {
    "no-restricted-syntax": [
      "error",
      {
        "selector": "Literal[value=/^#[0-9a-fA-F]{3,8}$/]",
        "message": "Use Tailwind classes or designTokens.ts. No inline hex colors."
      }
    ]
  }
}
```

Override only in `designTokens.ts` itself.

**Sprint exit checklist:**

- [x] Tailwind config has emerald accent + custom radius/shadow/font-size scale
- [x] Poppins loaded via `next/font/google` with `--font-poppins` variable
- [x] Typography, Button, Card, Input components all exist, all <300 lines, all using design tokens
- [x] `/design` page renders every primitive variant (note: `_design` is private in App Router, used `/design` with prod gate)
- [x] ESLint rule blocks inline hex colors
- [x] `frontend/src/lib/designTokens.ts` exists with locked values
- [ ] Screenshot the `/design` page and commit to `docs/design-system-v1.png` as a baseline (requires browser)
- [x] Conventional commit: `feat(design): design system v1 — Poppins, emerald, tokens`

**Visual reference — what "modern, attractive, professional" means for Sales OS:**

If a generated screen feels:

- Too friendly/playful → reduce border radius (use `rounded` not `rounded-xl`), remove emoji, increase font-weight on labels
- Too dense → increase `gap` values (`gap-2` → `gap-3`)
- Too sparse → reduce padding, tighten line-height
- Generic SaaS → check: are you using accent emerald sparingly (CTAs + key metrics only)? Are headings tight tracking? Are body texts `leading-relaxed`?
- Off-brand vs. Opsler → that's by design. Sales OS is sharper, denser, more "founder tool" than "trades software."

**The forbidden list (visual anti-patterns):**

- ❌ Rounded-full on anything except avatars, badges, and pill buttons
- ❌ Gradients on UI surfaces (charts OK)
- ❌ Drop shadows heavier than `shadow-raised`
- ❌ Pure black text — use `text-slate-900`
- ❌ Pure white on cards over white background — add a border
- ❌ Emoji in product UI (OK in onboarding/empty states)
- ❌ More than one accent color per screen
- ❌ Inline color values in JSX (`className="bg-[#10b981]"`) — always use named tokens
- ❌ Font weights other than 400/500/600/700

---

## Sprint 3 — Authentication

**Goal:** Users can sign up, verify email, log in, log out, refresh tokens, reset password. Role-based redirect after login (regular → `/dashboard`, superadmin → `/admin`).

**Estimated effort:** 4-5 days

**Skills to read first:**

- `skills/project-conventions/SKILL.md`
- `skills/code-quality-standards/SKILL.md`
- `skills/auth-implementation/SKILL.md` (mandatory — full read)
- `skills/building-backend/SKILL.md`
- `skills/building-frontend/SKILL.md`
- `skills/dynamodb-modeling/SKILL.md`

**Specs to read:**

- `docs/features/01-authentication.md`
- `docs/screens/01-auth-signup.md`
- `docs/screens/02-auth-login.md`
- `docs/screens/03-auth-forgot-password.md`
- `docs/screens/04-auth-reset-password.md`
- `docs/screens/05-auth-email-verification.md`

**Tasks:**

### 3.1 — Backend: User entity + repository

- `backend/src/features/auth/auth.types.ts` — `User`, `AuthContext`, `JwtClaims`, keys
- `backend/src/features/auth/auth.repository.ts` — get by userId, get by email (GSI5), create, update
- Wire DDB items: `USER#<userId> / PROFILE` (primary), `EMAIL#<email> / PROFILE` (GSI5)

### 3.2 — Backend: Session entity + repository

- `backend/src/features/auth/session.repository.ts` — create, getByRefreshTokenHash (GSI7), rotateRefreshToken, revoke
- DDB items: `USER#<userId> / SESSION#<sessionId>` + GSI7: `REFRESH#<hash> / SESSION#<sessionId>`

### 3.3 — Backend: Auth service

- `backend/src/features/auth/auth.service.ts` — signup, login, refresh, logout, switchWorkspace, confirmPassword, forgotPassword, resetPassword, verifyEmail
- Full reference: `skills/auth-implementation/SKILL.md`
- Argon2id hashing with locked params
- Rotation detection on refresh
- Account lockout after 10 failures in 15 min

### 3.4 — Backend: Auth schemas (Zod)

- `backend/src/features/auth/auth.schemas.ts` — schemas for every endpoint's input

### 3.5 — Backend: Auth controller

- `backend/src/features/auth/auth.controller.ts` — HTTP-aware layer, parses + calls service + writes envelope response + sets cookie
- Set refresh cookie with `buildRefreshCookieOpts()` from `skills/auth-implementation/SKILL.md`

### 3.6 — Backend: Auth routes

- `backend/src/lambdas/api/routes/auth.routes.ts` — POST signup, POST login, POST logout, POST refresh, POST forgot-password, POST reset-password, GET verify-email, GET me
- Apply rate limiting on signup (3/hour/IP), login (5/15min/IP), forgot-password (3/hour/IP)
- Wire into `app.ts`

### 3.7 — Backend: Email templates (transactional)

- `backend/src/lib/emailTemplates/verifyEmail.ts`
- `backend/src/lib/emailTemplates/resetPassword.ts`
- `backend/src/lib/emailTemplates/welcome.ts`
- `backend/src/lib/ses.ts` — `sesService.sendEmail()` from `skills/integrations/SKILL.md`
- SES sandbox: verify your dev email; ask for production access from AWS support before launch

### 3.8 — Frontend: Auth pages

- `frontend/src/app/(auth)/signup/page.tsx`
- `frontend/src/app/(auth)/login/page.tsx` — role-based redirect logic
- `frontend/src/app/(auth)/forgot-password/page.tsx`
- `frontend/src/app/(auth)/reset-password/page.tsx`
- `frontend/src/app/(auth)/verify-email/page.tsx`
- All forms use `react-hook-form` + `zod` + Typography labels + semantic HTML (`<fieldset>`, `<form>`)
- Reference: `skills/building-frontend/SKILL.md` (Forms section) + `skills/auth-implementation/SKILL.md` (LoginForm code)

### 3.9 — Frontend: Auth utilities

- `frontend/src/lib/serverSession.ts` — `getServerSession()` for layouts (calls `/auth/me` server-side)
- Wire `(app)/layout.tsx` to redirect to `/login` if no session
- Wire `(admin)/layout.tsx` to redirect to `/dashboard` if not superadmin

### 3.10 — Superadmin allowlist

- After signing up your superadmin email locally, get its userId
- Add to GitHub Actions secret `SUPERADMIN_USER_IDS`
- Redeploy backend
- Log in → confirm redirected to `/admin` (which doesn't exist yet — that's fine; 404 is OK for now)

### 3.11 — Tests (mandatory)

- `auth.service.test.ts` — login success/failure, password hash verification, rate limiting, lockout
- `session.repository.test.ts` — refresh token rotation, replay detection
- `logger.test.ts` — verify password/token fields are `[REDACTED]` in logs (from `skills/testing-discipline/SKILL.md`)
- `crypto.test.ts` — round-trip, tampering rejection (from `skills/testing-discipline/SKILL.md`)

**Sprint exit checklist:**

- [x] All auth flows work end-to-end (signup → verify → login → use app → refresh → logout)
- [x] Logging in as superadmin email redirects to `/admin`; regular user redirects to `/dashboard`
- [x] Refresh token in httpOnly cookie; access token in memory only
- [ ] All tests from 3.11 pass (deferred — test infrastructure to be added)
- [ ] Cross-workspace test (will be added in Sprint 4 once workspaces exist)
- [x] No `any`, no `@ts-ignore`, no files >300 lines
- [x] Conventional commit: `feat(auth): authentication, sessions, role-based redirect`

---

## Sprint 4 — Workspaces, Team, Invites

**Goal:** A user belongs to one or more workspaces. Owner can invite members. Members can switch workspaces.

**Estimated effort:** 3-4 days

**Skills to read first:**

- `skills/project-conventions/SKILL.md` + `skills/code-quality-standards/SKILL.md`
- `skills/building-backend/SKILL.md`, `skills/building-frontend/SKILL.md`
- `skills/dynamodb-modeling/SKILL.md`
- `skills/integrations/SKILL.md` (for invite email sending)

**Specs to read:**

- `docs/features/03-workspace-management.md`
- `docs/features/24-team-management.md`
- `docs/screens/06-auth-accept-invite.md`
- `docs/screens/18-settings-workspace.md`
- `docs/screens/19-settings-team.md`

**Tasks:**

### 4.1 — Workspace entity + repository

- `backend/src/features/workspaces/workspace.types.ts`
- `backend/src/features/workspaces/workspace.repository.ts`
- DDB: `WS#<workspaceId> / METADATA`

### 4.2 — Membership entity + repository

- `backend/src/features/workspaces/membership.repository.ts`
- DDB: `WS#<workspaceId> / MEMBER#<userId>` + GSI1: `USER#<userId> / WS#<workspaceId>` (for listing user's workspaces)

### 4.3 — Subscription default (free tier)

- On workspace creation, create a `WS#<id> / SUBSCRIPTION` item with tier=`free`
- Real billing comes in Sprint 20

### 4.4 — Workspace service

- `backend/src/features/workspaces/workspace.service.ts` — create, get, update, delete, listForUser
- On signup, auto-create a personal workspace (the signup user is owner)

### 4.5 — Workspace controller + routes

- `GET /workspaces` (list mine), `GET /workspaces/:id`, `POST /workspaces`, `PATCH /workspaces/:id`, `DELETE /workspaces/:id`
- `POST /auth/switch-workspace` (from `skills/auth-implementation/SKILL.md`)

### 4.6 — Invite entity + repository

- `backend/src/features/invites/invite.types.ts`
- DDB: `WS#<workspaceId> / INVITE#<inviteId>` + GSI2: `INVITE_TOKEN#<tokenHash> / WS#<workspaceId>` (for accept-by-token)
- TTL: 7 days

### 4.7 — Invite service + endpoints

- Owner: `POST /workspaces/:id/invites` (creates invite, sends email)
- Public: `GET /invites/:token` (validate invite by token)
- Authenticated: `POST /invites/:token/accept` (consume invite, add membership)
- `POST /workspaces/:id/members/:userId/remove` (owner only)
- `PATCH /workspaces/:id/members/:userId` (change role — owner only)

### 4.8 — Email template: invite

- `backend/src/lib/emailTemplates/inviteWorkspace.ts`

### 4.9 — Frontend: Settings → Workspace

- `frontend/src/app/(app)/settings/workspace/page.tsx`
- Edit name, logo, branding (deferred to Sprint 23 polish)

### 4.10 — Frontend: Settings → Team

- `frontend/src/app/(app)/settings/team/page.tsx`
- List members, invite form, remove member, change role

### 4.11 — Frontend: Accept invite page

- `frontend/src/app/invite/[token]/page.tsx`
- If not logged in: prompt to sign up / log in
- If logged in: accept invite, redirect to workspace

### 4.12 — Frontend: Workspace switcher

- Component in sidebar/topbar
- Calls `/auth/switch-workspace` and updates session

### 4.13 — Workspace isolation tests (CRITICAL)

- Add tests per `skills/testing-discipline/SKILL.md` — Workspace Isolation Tests section
- One test minimum per service method that accepts workspaceId

**Sprint exit checklist:**

- [x] Signup auto-creates workspace; user can switch between workspaces
- [x] Invite flow works end-to-end (owner sends → recipient gets email → clicks link → signs up / logs in → joins workspace)
- [ ] Workspace isolation tests pass on every service
- [x] Member role enforced (only owner can invite, remove, change roles)
- [x] Conventional commit: `feat(workspaces): multi-workspace, memberships, invites`

---

## Sprint 5 — Onboarding

**Goal:** New user is guided through a 4-step gamified onboarding that produces an "aha moment" within the first hour.

**Estimated effort:** 2-3 days

**Skills to read first:** `project-conventions`, `code-quality-standards`, `building-frontend`, `building-backend`

**Specs to read:**

- `docs/features/02-onboarding.md`
- `docs/screens/07-onboarding.md`

**Tasks:**

### 5.1 — Onboarding state on user record

- Add `onboardingStep` (0-4), `onboardingCompletedAt` to user record
- Default to `0` on signup

### 5.2 — Onboarding API

- `GET /onboarding` — current progress
- `POST /onboarding/advance` — advance to next step (idempotent)
- `POST /onboarding/complete` — mark complete

### 5.3 — Onboarding page

- `frontend/src/app/onboarding/page.tsx`
- 4-step UI with progress bar (gamified, animated)
- After signup → auto-redirect here if `onboardingStep < 4`

### 5.4 — Email nudges for incomplete steps

- Scheduled job (added to scheduled Lambda — Sprint 1 may not have built this yet; add now): every 24h, find users with `onboardingStep < 4` and `lastNudgeAt > 24h ago`
- Send appropriate nudge email per step
- Mark `lastNudgeAt`

### 5.5 — Aha moment metric

- Log `onboarding.aha_reached` event when user completes their first deal/proposal
- Will be useful for cohort analysis later

**Sprint exit checklist:**

- [x] New signup → onboarding → completing all 4 steps → lands on dashboard
- [x] Email nudge fires for incomplete onboarding (manually test by waiting or adjusting timer)
- [x] Conventional commit: `feat(onboarding): 4-step gamified onboarding`

---

## Sprint 6 — Contacts CRM

**Goal:** Users can add, edit, search, and delete contacts and companies. Contact detail shows linked deals (Sprint 7 adds the linkage).

**Estimated effort:** 3-4 days

**Skills to read first:** `project-conventions`, `code-quality-standards`, `building-backend`, `dynamodb-modeling`, `building-frontend`

**Specs to read:**

- `docs/features/14-contacts-management.md`
- `docs/screens/12-contacts-list.md`
- `docs/screens/13-contact-detail.md`

**Tasks:**

### 6.1 — Contact entity + repository

- `backend/src/features/contacts/contact.types.ts`
- `backend/src/features/contacts/contact.repository.ts`
- DDB: `WS#<workspaceId> / CONTACT#<contactId>`
- `_search` field: `name + email + phone + companyName` lowercased

### 6.2 — Company entity + repository

- DDB: `WS#<workspaceId> / COMPANY#<companyId>`

### 6.3 — Contact service + controller + routes

- CRUD + search/list/get with cursor pagination
- `GET /contacts?q=foo&cursor=...&limit=50`
- `POST /contacts`, `GET /contacts/:id`, `PATCH /contacts/:id`, `DELETE /contacts/:id`

### 6.4 — Frontend: Contacts list

- `frontend/src/app/(app)/contacts/page.tsx`
- SWR fetch, search input, infinite scroll via cursor, empty state, loading skeleton

### 6.5 — Frontend: Contact detail

- `frontend/src/app/(app)/contacts/[id]/page.tsx`
- Sections: profile, company, deals (empty for now), activity (Sprint 23)

### 6.6 — Bulk import (optional v1)

- CSV upload, parse, validate, create
- Defer if pressed for time; add to backlog

**Sprint exit checklist:**

- [x] Contacts CRUD works
- [x] Search returns matching contacts
- [x] Pagination works
- [x] Cross-workspace isolation test passes
- [x] Conventional commit: `feat(contacts): contacts and companies CRM`

---

## Sprint 7 — Deals & Pipeline

**Goal:** Users see their deals on a Kanban board (drag-and-drop between stages) and list view. Deal detail shows timeline of activities.

**Estimated effort:** 4-5 days

**Skills to read first:** `project-conventions`, `code-quality-standards`, `building-backend`, `dynamodb-modeling`, `building-frontend`

**Specs to read:**

- `docs/features/07-pipeline-views.md`
- `docs/features/08-deal-detail-timeline.md`
- `docs/features/09-custom-pipeline-stages.md`
- `docs/screens/09-pipeline.md`
- `docs/screens/10-deal-detail.md`

**Tasks:**

### 7.1 — Deal entity + repository

- `backend/src/features/deals/deal.types.ts`
- `backend/src/features/deals/deal.repository.ts`
- DDB: `WS#<workspaceId> / DEAL#<dealId>` + GSI10 for stage-sorted queries
- `_search` field: `name + companyName + contactName`

### 7.2 — Deal activities + timeline

- DDB: `WS#<workspaceId> / DEAL#<dealId>#ACTIVITY#<reverseTs>`
- Activity types: `created`, `stage_changed`, `value_updated`, `note_added`, `email_received`, `email_sent`, `proposal_sent`, `proposal_viewed`, `proposal_signed`

### 7.3 — Custom pipeline stages

- DDB: `WS#<workspaceId> / SETTING#pipeline_stages` (array of `{ id, name, order, isClosed, isWon }`)
- Default stages on workspace creation: Discovery, Proposal, Negotiation, Won, Lost

### 7.4 — Deal service + controller + routes

- CRUD + list (with optional stage filter) + stage change endpoint
- Pipeline stage management endpoints (owner only)
- Link contact + company to deal

### 7.5 — Frontend: Pipeline page

- `frontend/src/app/(app)/pipeline/page.tsx`
- Kanban view (default) with `@dnd-kit/core`
- List view toggle (URL state)
- Filters (stage, owner, value range, date) — URL state
- Empty state: "Connect Gmail to auto-build your pipeline" or "Create a deal"

### 7.6 — Frontend: Deal detail

- `frontend/src/app/(app)/deals/[id]/page.tsx`
- Sections (each its own component, each <300 lines):
  - DealHeader.tsx — name, stage, value
  - DealOverview.tsx — company, contact, expected close
  - DealTimeline.tsx — activity feed
  - DealActions.tsx — generate proposal (Sprint 12), follow-up (Sprint 13)

### 7.7 — Real-time updates (placeholder)

- Will be wired in Sprint 10
- For now, SWR revalidation on focus is enough

### 7.8 — Tests

- Service tests for stage change, cross-workspace isolation
- Component test: kanban drag-and-drop calls update endpoint optimistically

**Sprint exit checklist:**

- [x] Deals CRUD works
- [x] Kanban drag-and-drop updates stage
- [x] Timeline shows activities chronologically (newest first)
- [x] Custom pipeline stages can be created/reordered/renamed
- [x] Conventional commit: `feat(deals): pipeline, kanban, deal detail, timeline`

---

## Sprint 8 — Gmail Integration

**Goal:** User connects Gmail (app password). Backend polls IMAP every 2 min, ingests emails. SMTP send from connected account.

**Estimated effort:** 3-4 days

**Skills to read first:** `project-conventions`, `code-quality-standards`, `integrations` (mandatory full read), `building-backend`

**Specs to read:**

- `docs/features/04-gmail-integration.md`
- `docs/screens/20-settings-integrations.md` (Gmail section)

**Tasks:**

### 8.1 — Integration entity + repository

- `backend/src/features/integrations/integration.types.ts`
- DDB: `WS#<workspaceId> / INTEGRATION#<type>` (type: `gmail`, `google_calendar`, `slack`, `dodo`)
- `encryptedCredentials` field uses `encrypt()` from `lib/crypto.ts`

### 8.2 — Gmail connect flow (backend)

- `POST /integrations/gmail/connect` — accept `{ email, appPassword }`, verify with imapflow, encrypt + store
- `POST /integrations/gmail/disconnect` — wipe credentials per `integrations` skill disconnect pattern
- `GET /integrations/gmail/status` — return health metadata (lastSuccessAt, consecutiveFailures)

### 8.3 — Email-worker Lambda

- Add to `serverless.yml`: `email-worker` with 1024MB / 300s, EventBridge cron `rate(2 minutes)`
- `backend/src/lambdas/email-worker/index.ts` — entry
- `backend/src/lambdas/email-worker/imapPoller.ts` — code in `skills/integrations/SKILL.md`
- For each connected integration: poll IMAP since `lastSuccessAt`, ingest new messages

### 8.4 — Email ingest service

- `backend/src/features/email/email.service.ts` — `ingestEmail(workspaceId, imapMessage)`
- Parse envelope, body, threading headers
- Store as DDB: `WS#<workspaceId> / EMAIL#<emailId>`
- Compute thread ID from References/In-Reply-To headers
- Publish EventBridge: `email.received` (consumed by ai-worker for classification in Sprint 11)

### 8.5 — SMTP send service

- `backend/src/features/email/smtpSender.ts` — `sendViaUserSmtp` from `skills/integrations/SKILL.md`
- API endpoint: `POST /email/send { to, subject, html, inReplyTo? }`

### 8.6 — Frontend: Settings → Integrations (Gmail)

- `frontend/src/app/(app)/settings/integrations/page.tsx`
- Gmail card: connect form (email + app password), connected status, disconnect button
- Help text: how to generate Gmail app password (Google account → 2-step → app passwords)

### 8.7 — Tests

- imapPoller success path with mock IMAP
- Encrypt/decrypt round-trip on credentials
- Health tracking: failure increments `consecutiveFailures`; success resets to 0

**Sprint exit checklist:**

- [ ] User connects Gmail; credentials encrypted in DDB (verify in console)
- [ ] IMAP poll runs every 2 min; new emails appear in DDB
- [ ] Disconnect wipes credentials
- [ ] Conventional commit: `feat(integrations): gmail imap + smtp`

---

## Sprint 9 — Aggregated Inbox

**Goal:** User sees a unified inbox of all received emails, threaded, with sender, subject, snippet, time. Click → email thread view.

**Estimated effort:** 3 days

**Skills to read first:** `project-conventions`, `code-quality-standards`, `building-backend`, `building-frontend`, `dynamodb-modeling`

**Specs to read:**

- `docs/features/13-aggregated-inbox.md`
- `docs/screens/11-inbox.md`

**Tasks:**

### 9.1 — Inbox listing endpoint

- `GET /emails?cursor=...&q=...&unread=true|false`
- Query DDB by `WS#<workspaceId> / begins_with(EMAIL#)`, sort by `receivedAt` desc

### 9.2 — Email threading

- `GET /emails/threads/:threadId` — return all emails in thread
- Or query DDB by thread group key (consider adding `_thread` GSI if needed)

### 9.3 — Mark read/unread

- `PATCH /emails/:id { isRead: true|false }`

### 9.4 — Link to deal

- `PATCH /emails/:id { dealId: 'deal_...' }` — optional manual link
- Auto-link via classification in Sprint 11

### 9.5 — Frontend: Inbox page

- `frontend/src/app/(app)/inbox/page.tsx`
- List view with sender, subject, snippet, time, unread badge
- Filter: All / Unread / Linked to deal / Unlinked
- Click row → thread view (right panel on desktop, full page on mobile)

### 9.6 — Frontend: Email thread component

- `frontend/src/features/inbox/EmailThread.tsx`
- Messages stacked newest-first
- Reply box (sends via SMTP from Sprint 8)

**Sprint exit checklist:**

- [ ] Inbox shows all emails from connected Gmail accounts in workspace
- [ ] Threading groups related emails
- [ ] Read/unread toggle works
- [ ] Reply via SMTP works
- [ ] Conventional commit: `feat(inbox): aggregated inbox with threading`

---

## Sprint 10 — Real-time WebSocket

**Goal:** Pipeline + inbox update live when data changes. Multiple users in same workspace see changes immediately.

**Estimated effort:** 3-4 days

**Skills to read first:** `project-conventions`, `code-quality-standards`, `realtime-features` (mandatory full read), `building-backend`, `building-frontend`

**Specs to read:**

- `docs/features/27-realtime-websocket.md`

**Tasks:**

### 10.1 — WebSocket Lambdas

- Add to `serverless.yml`: `wsConnect`, `wsDisconnect`, `wsDefault`, `wsBroadcaster`
- `backend/src/lambdas/websocket/connect.ts` — verify JWT, store connection (code in `skills/realtime-features/SKILL.md`)
- `backend/src/lambdas/websocket/disconnect.ts` — cleanup
- `backend/src/lambdas/websocket/default.ts` — handle client messages (subscribe, ping, replay)
- `backend/src/lambdas/websocket/broadcaster.ts` — EventBridge → PostToConnection

### 10.2 — Connection registry in DDB

- DDB: `CONN#<connectionId> / METADATA` with 24h TTL
- Stores userId, workspaceId, isSuperAdmin, subscribedChannels (string set)

### 10.3 — Replay log

- DDB: `WS_EVENTS#<channel> / <messageId>` with 24h TTL
- `backend/src/features/realtime/replay.service.ts` — code in `skills/realtime-features/SKILL.md`

### 10.4 — Event publishing wiring

- Update existing services to publish `app.realtime_broadcast` events on entity changes:
  - `dealService.create/update/delete/stageChange` → `deal.*` events on `workspace:<id>` channel
  - `emailService.ingest` → `email.received` event
  - More events added as features are built

### 10.5 — Frontend: useRealtime hook

- `frontend/src/hooks/useRealtime.ts` — code in `skills/realtime-features/SKILL.md`
- Reconnect with exponential backoff + jitter
- Replay on reconnect using `sessionStorage.ws:lastSeenAt`

### 10.6 — Wire into pipeline + inbox

- Pipeline component subscribes to `workspace:<id>` channel; on relevant events, calls SWR `mutate()`
- Inbox component does the same for `email.received`

### 10.7 — Connection status indicator

- `frontend/src/components/ConnectionStatus.tsx` — code in `skills/realtime-features/SKILL.md`

### 10.8 — Tests

- WS subscribe authorization: user from workspace A cannot subscribe to `workspace:B`
- Disconnect cleanup
- Replay returns events since timestamp

**Sprint exit checklist:**

- [ ] Open two browser windows logged in as same workspace; move a deal in one → other updates within 2s
- [ ] Disconnect (close laptop), reconnect (open laptop), replay catches up
- [ ] Conventional commit: `feat(realtime): websocket live updates + replay`

---

## Sprint 11 — Email Classification + Auto-Built Pipeline

**Goal:** Incoming emails are classified by Haiku. Sales-related emails auto-create deals (with user confirmation or autopilot mode).

**Estimated effort:** 3 days

**Skills to read first:** `ai-features` (mandatory full read), `integrations`, `building-backend`

**Specs to read:**

- `docs/features/06-auto-built-pipeline.md`
- `docs/features/10-email-classification.md`

**Tasks:**

### 11.1 — ai-worker Lambda

- Add to `serverless.yml`: `aiWorker` 1024MB / 120s, EventBridge triggers
- `backend/src/lambdas/ai-worker/index.ts` — multiplexed handler by detail type

### 11.2 — Email classification service

- `backend/src/features/ai/emailClassification.service.ts`
- Haiku call with structured output (tool use + Zod) — pattern in `skills/ai-features/SKILL.md`
- Triggered by `email.received` event

### 11.3 — Auto-create deal

- If classification confidence >0.8 and is_sales_related: create draft deal
- Link email to deal
- Publish `deal.auto_created` event → notification (Sprint 19)
- User can accept/reject the auto-created deal

### 11.4 — AI usage tracking

- DDB: `WS#<workspaceId> / AI_USAGE#<YYYY-MM>` (counters per feature)
- DDB: `WS#<workspaceId> / AI_COST#<YYYY-MM>` (cost tracking)
- Use `recordUsage()` from `skills/ai-features/SKILL.md`

### 11.5 — Frontend: Auto-created deal review

- Notification: "3 deals auto-created from your inbox"
- Page or modal to accept/reject

### 11.6 — Tests

- Classification deterministic-ish (mock Anthropic responses)
- Quota enforcement on free tier (free = 0 AI features)

**Sprint exit checklist:**

- [ ] New sales-related email → deal auto-created (or surfaced for confirmation)
- [ ] AI usage logged in DDB
- [ ] Free tier blocked from AI features
- [ ] Conventional commit: `feat(ai): email classification + auto pipeline`

---

## Sprint 12 — AI Proposals

**Goal:** User creates proposals (manual editor + AI generation). Proposals have a public viewer with e-sign. Streaming via WebSocket during AI generation.

**Estimated effort:** 5-6 days (biggest sprint)

**Skills to read first:** `ai-features`, `realtime-features`, `building-backend`, `building-frontend`

**Specs to read:**

- `docs/features/18-ai-proposal-generation.md`
- `docs/features/19-proposal-editor.md`
- `docs/features/20-public-proposal-esign.md`
- `docs/screens/14-proposals-list.md`
- `docs/screens/15-new-proposal.md`
- `docs/screens/16-proposal-editor.md`
- `docs/screens/22-public-proposal-viewer.md`

**Tasks:**

### 12.1 — Proposal entity + repository

- DDB: `WS#<workspaceId> / PROPOSAL#<proposalId>`
- Public token: stored hashed; GSI11 for token lookup (add a GSI if needed — `skills/dynamodb-modeling/SKILL.md` reserved 10)
- Status: `draft`, `generating`, `ready`, `sent`, `viewed`, `signed`, `expired`

### 12.2 — Proposal CRUD

- `POST /proposals` (create draft)
- `GET /proposals` (list)
- `GET /proposals/:id` (read)
- `PATCH /proposals/:id` (edit)
- `DELETE /proposals/:id`
- `POST /proposals/:id/send` (generate public token, send via SMTP/SES)

### 12.3 — AI proposal generation

- `backend/src/features/proposals/proposalAi.service.ts`
- Sonnet 4.5 with system prompt cached
- Streamed via WebSocket → `proposal:<id>` channel
- `proposalGenerator.ts` in ai-worker — code in `skills/ai-features/SKILL.md`

### 12.4 — Proposal templates

- DDB: `WS#<workspaceId> / PROPOSAL_TEMPLATE#<templateId>` (workspace-defined)
- Or static defaults shipped with the product

### 12.5 — Public proposal viewer

- Frontend: `frontend/src/app/proposal/[token]/page.tsx` (no auth)
- Backend: `GET /public/proposals/:token` (validate token, return proposal)
- Track views: `POST /public/proposals/:token/view` → publish `proposal.viewed` event
- E-sign: `POST /public/proposals/:token/sign { name, email, signature }` → publish `proposal.signed`

### 12.6 — Frontend: Proposals list

- `frontend/src/app/(app)/proposals/page.tsx`

### 12.7 — Frontend: New proposal

- `frontend/src/app/(app)/proposals/new/page.tsx`
- Pick deal, template, or AI-generate
- Stream rendering as Sonnet outputs

### 12.8 — Frontend: Proposal editor

- `frontend/src/app/(app)/proposals/[id]/page.tsx`
- Section-based editor (markdown blocks)
- Preview mode
- Send dialog

### 12.9 — Real-time wiring

- `proposal.viewed` and `proposal.signed` events → workspace channel
- Owner sees real-time updates in deal timeline

### 12.10 — Tests

- AI cost tracking accuracy
- Tier quota enforcement (solo=25/mo, pro=100/mo, team=unlimited)
- Public token expiry
- Cross-workspace: workspace A's proposal cannot be edited by workspace B

**Sprint exit checklist:**

- [ ] User creates AI proposal; streaming renders in real-time
- [ ] Manual editor works
- [ ] Send → recipient receives email → opens link → sees branded proposal
- [ ] Recipient signs → owner notified, deal timeline updated, status changes
- [ ] Tier gating enforced
- [ ] Conventional commit: `feat(proposals): full proposal flow with AI + e-sign`

---

## Sprint 13 — AI Follow-up Drafts

**Goal:** User clicks "Generate follow-up" in deal detail. Haiku drafts a short follow-up email; user edits + sends.

**Estimated effort:** 2 days

**Skills to read first:** `ai-features`, `building-backend`, `building-frontend`

**Specs to read:**

- `docs/features/17-ai-followup-drafts.md`

**Tasks:**

### 13.1 — Follow-up draft service

- Backend service that pulls deal context + last email thread → Haiku → draft
- Quota tracked (solo=50/mo, pro=200/mo, team=unlimited)

### 13.2 — Endpoint

- `POST /deals/:id/draft-followup` → returns draft text + tone variants

### 13.3 — Frontend: in deal detail

- Button "Generate follow-up" → modal with draft + variants + edit + send

**Sprint exit checklist:**

- [ ] Follow-up drafted in <3s
- [ ] User can edit before sending
- [ ] Sent via user's SMTP
- [ ] Conventional commit: `feat(ai): follow-up draft generation`

---

## Sprint 14 — Voice Memos

**Goal:** User records voice memo on mobile/desktop. Transcribed by Deepgram. Summarized + action items extracted by Haiku. Saved as deal note.

**Estimated effort:** 3 days

**Skills to read first:** `ai-features`, `integrations`, `building-frontend`, `building-backend`

**Specs to read:**

- `docs/features/21-voice-memos.md`

**Tasks:**

### 14.1 — Deepgram client

- `backend/src/lib/deepgram.ts` — `deepgramService.transcribe(audioBuffer)`

### 14.2 — Voice memo upload + processing

- `POST /voice-memos { audioBase64, dealId? }` → returns memoId, status=processing
- Async (in ai-worker): transcribe → summarize → save → notify

### 14.3 — Frontend: Voice recorder

- `frontend/src/features/voice/VoiceRecorder.tsx`
- Web Audio API + MediaRecorder
- Mobile-friendly tap-to-record

### 14.4 — Frontend: Voice memo card on deal detail

- Transcript, summary, action items, audio playback

**Sprint exit checklist:**

- [ ] Voice memo → transcript + summary appears in deal timeline
- [ ] Action items extracted as TODOs
- [ ] Quota enforced (solo=30/mo, pro=120/mo, team=unlimited)
- [ ] Conventional commit: `feat(voice): voice memos with transcription + summary`

---

## Sprint 15 — Daily Brief, Needs-Attention, Smart Reminders

**Goal:** Each morning, user gets a Sonnet-composed daily brief. "Needs attention" panel surfaces deals slipping. Smart reminders fire when a deal goes silent.

**Estimated effort:** 4 days

**Skills to read first:** `ai-features`, `building-backend` (scheduled section)

**Specs to read:**

- `docs/features/15-ai-daily-brief.md`
- `docs/features/16-needs-attention-ranking.md`
- `docs/features/22-smart-reminders.md`

**Tasks:**

### 15.1 — Scheduled Lambda (build if not yet built)

- Add to `serverless.yml`: `scheduled` 512MB / 60s, EventBridge schedule
- Multiplex by detail in handler

### 15.2 — Daily brief generator

- Runs at 7am workspace time per user
- `backend/src/lambdas/scheduled/dailyBriefGenerator.ts`
- Gather signals (deals, emails, calendar) → Sonnet → email + in-app brief

### 15.3 — Needs-attention scoring

- `backend/src/features/ai/needsAttention.service.ts`
- Compute score per deal based on: time since last touch, stage, value, expected close
- Refresh nightly + on-demand

### 15.4 — Smart reminders

- Per-deal rules: if no activity in N days for stage X, fire reminder
- Configurable per workspace
- Delivered as notification (Sprint 19) + email

### 15.5 — Frontend

- Daily brief in dashboard (Sprint 23) + dedicated `/brief` page
- "Needs attention" panel on pipeline page

**Sprint exit checklist:**

- [x] Daily brief emails arrive at 7am local time
- [x] "Needs attention" deals surfaced correctly
- [x] Smart reminder fires after configured silence
- [x] Conventional commit: `feat(ai): daily brief, needs-attention, smart reminders`

---

## Sprint 16 — Brand Voice Tuning

**Goal:** Workspace captures brand voice (during onboarding or settings). All AI-generated content uses this voice.

**Estimated effort:** 1-2 days

**Skills to read first:** `ai-features`

**Specs to read:**

- `docs/features/23-brand-voice-tuning.md`

**Tasks:**

### 16.1 — Brand voice on workspace

- DDB attribute on workspace metadata: `brandVoice` (string, free-form description + 1-2 sample paragraphs)

### 16.2 — Wire into AI prompts

- Update proposal generation, follow-up drafts, daily brief to include brand voice in the cached prefix

### 16.3 — Settings UI

- Add to Settings → Workspace: brand voice editor with examples

**Sprint exit checklist:**

- [x] Brand voice editable
- [x] Test: change brand voice from "professional" to "casual" → next generated proposal reflects difference
- [x] Conventional commit: `feat(ai): brand voice tuning`

---

## Sprint 17 — Calendar Integration

**Goal:** User connects Google Calendar. Meeting context appears on deal timeline.

**Estimated effort:** 2-3 days

**Skills to read first:** `integrations` (Google OAuth section)

**Specs to read:**

- `docs/features/05-calendar-integration.md`
- `docs/screens/20-settings-integrations.md` (Calendar section)

**Tasks:**

### 17.1 — Google Cloud project

- Create OAuth client ID + secret in Google Cloud Console
- Add as GH Actions secrets: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`
- Add redirect URI: `https://api.<domain>/integrations/google-calendar/callback`

### 17.2 — Connect flow

- `GET /integrations/google-calendar/auth-url` → returns Google OAuth URL with state
- `GET /integrations/google-calendar/callback` → exchanges code for tokens, encrypts refresh token, stores
- Code in `skills/integrations/SKILL.md`

### 17.3 — Calendar sync

- Scheduled job (or webhook if Google supports for the use case): pull recent meetings
- Match meetings to deals by attendee email
- Add to deal timeline

### 17.4 — UI

- Settings → Integrations: Google Calendar card with connect/disconnect
- Deal detail: meetings section

**Sprint exit checklist:**

- [x] OAuth flow works
- [x] Meeting with deal's contact appears on deal timeline
- [x] Disconnect wipes refresh token
- [x] Conventional commit: `feat(integrations): google calendar`

---

## Sprint 18 — Slack Integration

**Goal:** Slack workspace can be connected. Slash commands work. Notifications can be pushed to Slack channel.

**Estimated effort:** 2-3 days

**Skills to read first:** `integrations` (Slack section)

**Specs to read:**

- `docs/features/11-slack-integration.md`
- `docs/screens/20-settings-integrations.md` (Slack section)

**Tasks:**

### 18.1 — Slack app setup

- Create app in Slack API console
- Get signing secret → GH Actions secret `SLACK_SIGNING_SECRET`
- Configure slash commands, OAuth scopes, event subscriptions

### 18.2 — Slack OAuth + webhook

- Connect flow → store team token (encrypted)
- `backend/src/lambdas/webhooks/slackWebhook.ts` with signature verification — code in `skills/integrations/SKILL.md`

### 18.3 — Slash commands

- `/salesos deal <name>` — quick deal create
- `/salesos brief` — get today's brief in Slack
- Defer commands if scope creep — start with notifications

### 18.4 — UI

- Settings → Integrations: Slack card

**Sprint exit checklist:**

- [x] Slack connected, signing secret verified
- [x] Notification (e.g., proposal signed) posts to Slack
- [x] Conventional commit: `feat(integrations): slack`

---

## Sprint 19 — Notifications

**Goal:** Centralized notification system: in-app, push, email, Slack. User can configure per-event preferences.

**Estimated effort:** 3 days

**Skills to read first:** `building-backend`, `building-frontend`, `realtime-features`

**Specs to read:**

- `docs/features/26-notifications.md`

**Tasks:**

### 19.1 — Notification entity

- DDB: `USER#<userId> / NOTIF#<reverseTs>#<notifId>` + GSI6 for unread filter

### 19.2 — Notification dispatcher

- `backend/src/features/notifications/notification.service.ts`
- Triggered by EventBridge for events like `deal.auto_created`, `proposal.viewed`, `proposal.signed`, `reminder.due`, `daily_brief.ready`
- Fan out to enabled channels per user prefs

### 19.3 — Push notifications

- VAPID keys already in env (Sprint 0)
- `backend/src/features/notifications/push.service.ts` using `web-push`
- DDB: `USER#<userId> / PUSH_SUBSCRIPTION#<endpoint>`
- `POST /notifications/push/subscribe` from frontend

### 19.4 — Frontend: notification center

- Bell icon in topbar with unread badge
- Dropdown or full page: `frontend/src/app/(app)/notifications/page.tsx`
- Mark read/all read
- Settings → Profile → Notification preferences

### 19.5 — Push subscription UI

- Contextual prompt ("Enable notifications to know when prospects view your proposals")
- `frontend/src/lib/pushNotifications.ts` from `skills/building-frontend/SKILL.md`

**Sprint exit checklist:**

- [x] In-app, push, email, Slack notifications all working
- [x] User can configure preferences per event type
- [ ] Conventional commit: `feat(notifications): unified notification system`

---

## Sprint 20 — Billing & Subscriptions (Dodo)

**Goal:** Users can upgrade from Free → Solo/Pro/Team via Dodo. Tier enforcement everywhere. Webhook handler. Reconciliation job.

**Estimated effort:** 4-5 days

**Skills to read first:** `integrations` (Dodo section, mandatory full read)

**Specs to read:**

- `docs/features/25-billing-dodo.md`
- `docs/screens/21-settings-billing.md`

**Tasks:**

### 20.1 — Dodo product setup

- In Dodo dashboard: create Solo ($49), Pro ($99), Team ($199), Team Seat ($39) products
- Save product IDs (won't be secrets — public; just config)

### 20.2 — Subscription entity

- DDB: `WS#<workspaceId> / SUBSCRIPTION`
- Fields: tier, dodoCustomerId, dodoSubscriptionId, status, currentPeriodEnd, seatCount

### 20.3 — Checkout flow

- `POST /billing/checkout { tier, seatCount? }` → create Dodo checkout session → return URL
- Frontend redirects user to Dodo hosted checkout

### 20.4 — Webhook handler

- `webhooks` Lambda → `/webhooks/dodo` route
- Signature verify (HMAC) + idempotency check
- Code in `skills/integrations/SKILL.md`
- Handle: subscription.created, subscription.updated, subscription.canceled, invoice.paid, invoice.payment_failed
- Map customer/subscription IDs → workspaceId via GSI3, GSI4

### 20.5 — Tier enforcement middleware

- `requireTier(tier)` middleware
- Apply to all AI endpoints, team-size checks, etc.

### 20.6 — Reconciliation job

- `backend/src/lambdas/scheduled/dodoReconciliation.ts` — code in `skills/integrations/SKILL.md`
- Daily, catches missed webhooks

### 20.7 — Frontend: Billing page

- `frontend/src/app/(app)/settings/billing/page.tsx`
- Current plan, usage, upgrade buttons, payment history, invoices

### 20.8 — Tests

- Webhook signature rejection
- Idempotency (replay same event → no double-update)
- Tier enforcement (free user → AI endpoint → 402)

**Sprint exit checklist:**

- [x] User upgrades Free → Solo successfully
- [x] Webhook updates subscription
- [x] Tier-gated endpoints reject lower tiers
- [x] Reconciliation catches a manually-simulated missed webhook
- [ ] Conventional commit: `feat(billing): dodo payments integration`

---

## Sprint 21 — Search & Filters

**Goal:** Universal search bar finds deals, contacts, emails, proposals across the workspace.

**Estimated effort:** 2 days

**Skills to read first:** `dynamodb-modeling`, `building-frontend`

**Specs to read:**

- `docs/features/30-search-filters.md`

**Tasks:**

### 21.1 — Search endpoint

- `GET /search?q=acme&types=deal,contact,email,proposal`
- Backend queries each entity type in parallel, applies `contains(_search, q)` filter, merges results

### 21.2 — Search UI

- Command palette (`cmdk` library) — global keyboard shortcut ⌘K
- Grouped results by type
- Click → navigate to entity

### 21.3 — Search history (optional)

- DDB: `USER#<userId> / SEARCH_HISTORY#<reverseTs>` (last 50)

**Sprint exit checklist:**

- [ ] ⌘K opens command palette
- [ ] Search returns matching entities across types
- [ ] Conventional commit: `feat(search): universal search`

---

## Sprint 22 — Audit Logging

**Goal:** Every critical action (auth, billing, admin, sensitive data changes) writes an audit log entry. Owners + superadmins can view audit log.

**Estimated effort:** 2 days

**Skills to read first:** `building-backend`, `dynamodb-modeling`

**Specs to read:**

- `docs/features/29-audit-logging.md`

**Tasks:**

### 22.1 — Audit service

- `backend/src/features/audit/audit.service.ts` — `auditLog(ctx, { type, entityType, entityId, metadata })`
- DDB: `WS#<workspaceId>#AUDIT / <reverseTs>#<auditId>` + GSI8 (by type), GSI9 (by entity)

### 22.2 — Wire calls

- Every service that modifies data calls `auditLog`
- Auth flows (login, logout, password change) already call it (Sprint 3)
- Sensitive admin actions (Sprint 26)

### 22.3 — Frontend: Audit log viewer

- Settings → Workspace → Audit (owner only)
- Filters: actor, type, entity, date range
- TTL per tier: free=7d, solo/pro=30d, team=365d (set on insert)

**Sprint exit checklist:**

- [ ] Every critical action produces an audit log entry
- [ ] Audit log viewable in UI with filters
- [ ] Tier-based retention works
- [ ] Conventional commit: `feat(audit): audit logging`

---

## Sprint 23 — Dashboard

**Goal:** Personalized landing page showing daily brief, needs attention, recent activity, key metrics.

**Estimated effort:** 2-3 days

**Skills to read first:** `building-frontend`

**Specs to read:**

- `docs/screens/08-dashboard.md`

**Tasks:**

### 23.1 — Dashboard endpoint

- `GET /dashboard` — aggregated metrics + daily brief + needs-attention deals + recent activity

### 23.2 — Frontend: Dashboard page

- `frontend/src/app/(app)/dashboard/page.tsx`
- Hero: daily brief
- Sections: needs attention, pipeline summary, recent activity, AI usage
- Mobile-first responsive

**Sprint exit checklist:**

- [ ] Dashboard loads in <1.5s
- [ ] All sections render
- [ ] Conventional commit: `feat(dashboard): personalized dashboard`

---

## Sprint 24 — Chrome Extension

**Goal:** Chrome extension lets users save a contact/deal from LinkedIn, Gmail, or any page with one click.

**Estimated effort:** 3-4 days

**Skills to read first:** `integrations` (Chrome extension section)

**Specs to read:**

- `docs/features/12-chrome-extension.md`

**Tasks:**

### 24.1 — Separate codebase

- Create `chrome-extension/` folder at repo root (NOT inside `frontend/`)
- Manifest V3
- Vite or webpack setup

### 24.2 — API key system (backend)

- `backend/src/features/apiKeys/`
- DDB: `WS#<workspaceId> / API_KEY#<keyId>` + GSI for hash lookup
- `POST /api-keys` — create (owner only), reveal once
- `DELETE /api-keys/:id` — revoke
- Update authenticate middleware to handle `apikey_` prefix (code in `skills/integrations/SKILL.md`)

### 24.3 — Extension UI

- Popup with current page context
- "Save as contact / Save as deal" buttons
- LinkedIn / Gmail scrapers for contact info

### 24.4 — Frontend: API key management

- Settings → API keys page
- Create, revoke, see last used

**Sprint exit checklist:**

- [ ] Extension can be loaded unpacked in Chrome
- [ ] Save contact from LinkedIn works
- [ ] Save deal from Gmail works
- [ ] API key auth works
- [ ] Conventional commit: `feat(extension): chrome extension v1`

---

## Sprint 25 — PWA & Mobile Polish

**Goal:** PWA install conversion is solid. Mobile is excellent at 320px width. Push notifications work end-to-end.

**Estimated effort:** 2-3 days

**Skills to read first:** `building-frontend` (PWA + Mobile sections), `code-quality-standards`

**Specs to read:**

- `docs/features/28-pwa-mobile.md`

**Tasks:**

### 25.1 — Mobile audit

- Test every page at 320px, 375px, 414px
- Bottom tab bar on mobile (vs sidebar on desktop)
- Modals → bottom sheets on mobile
- Tables → card lists on mobile

### 25.2 — PWA polish

- Custom install prompt timing (after first deal/proposal)
- App icon variants
- Splash screens
- Theme colors

### 25.3 — Push notifications end-to-end

- Permission prompt in context
- Subscribe → backend stores subscription
- Test push for a real event (proposal viewed)

### 25.4 — Accessibility audit

- Run axe DevTools on every page
- Fix violations (contrast, labels, aria)
- Keyboard navigation walkthrough

**Sprint exit checklist:**

- [ ] Lighthouse PWA score ≥95
- [ ] Lighthouse Accessibility score ≥95
- [ ] Lighthouse Mobile Performance score ≥80
- [ ] Push notification works on iOS Safari (PWA) and Android Chrome
- [ ] Conventional commit: `chore(pwa): mobile + pwa polish`

---

## Sprint 26 — Superadmin Portal

**Goal:** Superadmin can view all workspaces, users, audit log. Read-only + a few toggles. No impersonation in v1.

**Prerequisite:** Feature spec `docs/features/31-superadmin-portal.md` must be written first. Ask Claude (or write yourself) using the same format as the other 30 specs.

**Estimated effort:** 3-4 days

**Skills to read first:** `auth-implementation` (superadmin section), `building-frontend`, `building-backend`

**Specs to read:**

- `docs/features/31-superadmin-portal.md` (write first if missing)

**Tasks:**

### 26.1 — Admin routes (backend)

- `backend/src/lambdas/api/routes/admin.routes.ts`
- `requireSuperAdmin` middleware on every route
- Endpoints: list workspaces, get workspace, list users, get user, search audit log, toggle workspace status, etc.

### 26.2 — Re-auth password helper

- `confirmPassword` service method (already exists from Sprint 3)
- Required for any write action in admin

### 26.3 — Frontend: Admin pages

- `frontend/src/app/(admin)/admin/page.tsx` (overview)
- `frontend/src/app/(admin)/admin/workspaces/page.tsx`
- `frontend/src/app/(admin)/admin/workspaces/[id]/page.tsx`
- `frontend/src/app/(admin)/admin/users/page.tsx`
- `frontend/src/app/(admin)/admin/users/[id]/page.tsx`
- `frontend/src/app/(admin)/admin/audit/page.tsx`

### 26.4 — Audit every admin action

- Every write goes through `auditService.log({ ..., actorType: 'superadmin' })`

**Sprint exit checklist:**

- [ ] Superadmin can view all workspaces + users
- [ ] Non-superadmin gets 403 on any `/admin/*` route
- [ ] All admin write actions require password re-auth
- [ ] All admin actions audit-logged
- [ ] Conventional commit: `feat(admin): superadmin portal v1`

---

## Sprint 27 — Testing & QA Pass

**Goal:** Pre-launch quality bar. All workspace isolation tests in place. E2E for top 5 flows. Acceptance criteria walked through.

**Estimated effort:** 3-5 days

**Skills to read first:** `testing-discipline` (full read)

**Specs to read:**

- Every feature spec's "Acceptance criteria" section

**Tasks:**

### 27.1 — Workspace isolation pass

- Verify every service method has a cross-workspace test
- Add missing ones

### 27.2 — Logger masking pass

- Verify masking test covers all REDACT_FIELDS
- Manually grep CloudWatch logs in dev for any leaked passwords/tokens/keys

### 27.3 — E2E suite

- Playwright tests for top 5 flows (from `skills/testing-discipline/SKILL.md`):
  1. Signup → verify → onboarding → first deal
  2. Login (regular) → /dashboard
  3. Login (superadmin) → /admin
  4. Proposal: create → AI generate → send → recipient signs
  5. Connect Gmail → email arrives → deal auto-created

### 27.4 — Acceptance criteria walkthrough

- For every feature spec, manually verify each acceptance criterion
- Log any gaps; fix or backlog

### 27.5 — Performance audit

- API p95 <500ms (excl. AI)
- FCP <1.5s on 3G
- DDB query <50ms p95
- Lambda cold start <800ms

### 27.6 — Security audit

- Run an automated scan (e.g., Snyk)
- Manual check: every endpoint requires auth (except listed exceptions)
- Every endpoint has Zod validation
- Every endpoint scopes by workspaceId

**Sprint exit checklist:**

- [ ] All tests pass; coverage thresholds met
- [ ] E2E suite green
- [ ] Performance targets met
- [ ] Security scan clean
- [ ] Conventional commit: `chore(qa): pre-launch testing pass`

---

## Sprint 28 — Launch Prep

**Goal:** Production-ready. Monitoring in place. Beta users ready to be onboarded.

**Estimated effort:** 2-3 days

**Skills to read first:** `project-conventions` (cost guardrails, performance budgets)

**Tasks:**

### 28.1 — Production environment

- Deploy backend to `prod` stage
- Deploy frontend to Amplify `main` (prod) branch
- Custom domain attached (Cert via ACM)

### 28.2 — Monitoring & alarms

- CloudWatch alarms: billing >$50/$100/$200/mo, Lambda errors >1%, p95 latency >1s
- SES bounce rate alarm

### 28.3 — Documentation

- README at repo root: setup, deploy, environment
- `docs/runbooks/` folder with operational procedures (e.g., rotating master key, replaying webhooks)
- Public-facing docs (defer to post-launch)

### 28.4 — Beta launch checklist

- 10 beta users identified
- Personal onboarding plan (1:1 calls)
- Feedback collection mechanism (Tally, Typeform, or in-app)
- Bug report template

### 28.5 — Go-to-market basics (not in PLAN scope but mention)

- Landing page (could be Amplify, separate from app)
- Pricing page
- Privacy policy + ToS

**Sprint exit checklist:**

- [ ] Prod deployed, healthy
- [ ] Alarms configured
- [ ] First beta user onboarded
- [ ] Conventional commit: `chore(launch): production launch`

---

## Reference Index

### Spec files (one source of truth per topic)

**Master specs:**

- `docs/saas-locked-spec.md` — locked product + technical decisions
- `docs/app-structure.md` — IA, navigation, route map
- `docs/features.md` — feature inventory + tier matrix
- `docs/PLAN.md` — this file

**Feature specs (30 + 1 to write):**

- `docs/features/01-authentication.md`
- `docs/features/02-onboarding.md`
- `docs/features/03-workspace-management.md`
- `docs/features/04-gmail-integration.md`
- `docs/features/05-calendar-integration.md`
- `docs/features/06-auto-built-pipeline.md`
- `docs/features/07-pipeline-views.md`
- `docs/features/08-deal-detail-timeline.md`
- `docs/features/09-custom-pipeline-stages.md`
- `docs/features/10-email-classification.md`
- `docs/features/11-slack-integration.md`
- `docs/features/12-chrome-extension.md`
- `docs/features/13-aggregated-inbox.md`
- `docs/features/14-contacts-management.md`
- `docs/features/15-ai-daily-brief.md`
- `docs/features/16-needs-attention-ranking.md`
- `docs/features/17-ai-followup-drafts.md`
- `docs/features/18-ai-proposal-generation.md`
- `docs/features/19-proposal-editor.md`
- `docs/features/20-public-proposal-esign.md`
- `docs/features/21-voice-memos.md`
- `docs/features/22-smart-reminders.md`
- `docs/features/23-brand-voice-tuning.md`
- `docs/features/24-team-management.md`
- `docs/features/25-billing-dodo.md`
- `docs/features/26-notifications.md`
- `docs/features/27-realtime-websocket.md`
- `docs/features/28-pwa-mobile.md`
- `docs/features/29-audit-logging.md`
- `docs/features/30-search-filters.md`
- `docs/features/31-superadmin-portal.md` ⚠️ to be written before Sprint 26

**Screen specs (22):**

- `docs/screens/01-auth-signup.md`
- `docs/screens/02-auth-login.md`
- `docs/screens/03-auth-forgot-password.md`
- `docs/screens/04-auth-reset-password.md`
- `docs/screens/05-auth-email-verification.md`
- `docs/screens/06-auth-accept-invite.md`
- `docs/screens/07-onboarding.md`
- `docs/screens/08-dashboard.md`
- `docs/screens/09-pipeline.md`
- `docs/screens/10-deal-detail.md`
- `docs/screens/11-inbox.md`
- `docs/screens/12-contacts-list.md`
- `docs/screens/13-contact-detail.md`
- `docs/screens/14-proposals-list.md`
- `docs/screens/15-new-proposal.md`
- `docs/screens/16-proposal-editor.md`
- `docs/screens/17-settings-profile.md`
- `docs/screens/18-settings-workspace.md`
- `docs/screens/19-settings-team.md`
- `docs/screens/20-settings-integrations.md`
- `docs/screens/21-settings-billing.md`
- `docs/screens/22-public-proposal-viewer.md`

### Skill files (10 + README)

**Read EVERY session:**

- `skills/project-conventions/SKILL.md`
- `skills/code-quality-standards/SKILL.md`

**Read by domain:**

- `skills/building-frontend/SKILL.md`
- `skills/building-backend/SKILL.md`
- `skills/auth-implementation/SKILL.md`
- `skills/dynamodb-modeling/SKILL.md`
- `skills/integrations/SKILL.md`
- `skills/ai-features/SKILL.md`
- `skills/realtime-features/SKILL.md`
- `skills/testing-discipline/SKILL.md`

**Index:**

- `skills/README.md`

### Code locations (built progressively)

**Backend (`backend/src/`):**

- `lib/` — shared utilities (env, ddb, jwt, crypto, logger, response, errors, eventbridge, retry, ai, ses, deepgram, dodo)
- `lambdas/api/` — Express app + routes + middleware
- `lambdas/ai-worker/` — Anthropic processing
- `lambdas/email-worker/` — IMAP poll + SMTP send
- `lambdas/webhooks/` — Dodo, Slack, SES
- `lambdas/websocket/` — connect, disconnect, default, broadcaster
- `lambdas/scheduled/` — daily brief, reminders, reconciliation
- `features/<feature>/` — controllers + services + repositories + schemas + types per feature
- `constants/` — DealStages, Tiers, ErrorCodes, RealtimeEvents
- `types/` — cross-feature types only

**Frontend (`frontend/src/`):**

- `app/` — Next.js App Router (auth, app, admin route groups + public proposal viewer + onboarding + invite)
- `components/` — Typography, base UI components
- `features/<feature>/` — feature-specific components + hooks
- `lib/` — env, apiClient, authClient, logger, cn, pushNotifications, serverSession
- `hooks/` — useRealtime, etc.
- `constants/` — per-feature constants
- `types/` — local types

### Environment variables

**Backend (Lambda env vars, injected from GH Actions secrets):**

- `STAGE`, `AWS_REGION`, `MAIN_TABLE`, `EVENT_BUS_NAME`, `WS_API_ENDPOINT`
- `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`
- `MASTER_ENCRYPTION_KEY`
- `ANTHROPIC_API_KEY`, `DODO_API_KEY`, `DODO_WEBHOOK_SECRET`, `DEEPGRAM_API_KEY`
- `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` (Sprint 17+)
- `SLACK_SIGNING_SECRET` (Sprint 18+)
- `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- `SUPERADMIN_USER_IDS`
- `APP_URL`, `API_URL`, `ADMIN_URL` (optional)

**Frontend (Amplify env vars per branch):**

- `NEXT_PUBLIC_API_URL`
- `NEXT_PUBLIC_WS_URL`
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_FE_LOGS_ENABLED` (`true` dev/staging, `false` prod)
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- `NEXT_PUBLIC_DODO_PUBLIC_KEY` (Sprint 20+)

### Decision log (don't deviate)

| Topic                 | Decision                                | Source                                   |
| --------------------- | --------------------------------------- | ---------------------------------------- |
| Frontend hosting      | AWS Amplify (not Vercel)                | `skills/project-conventions/SKILL.md`    |
| Backend runtime       | Express on Lambda via serverless-http   | `skills/project-conventions/SKILL.md`    |
| Lambda split          | 6 functions by resource profile         | `skills/building-backend/SKILL.md`       |
| Database              | DynamoDB single-table, zero scans       | `skills/dynamodb-modeling/SKILL.md`      |
| Secrets               | Lambda env vars (no Secrets Manager)    | `skills/project-conventions/SKILL.md`    |
| Credential encryption | AES-256-GCM (no KMS)                    | `skills/integrations/SKILL.md`           |
| Payments              | Dodo (not Stripe)                       | `skills/project-conventions/SKILL.md`    |
| Auth                  | Custom JWT + argon2id                   | `skills/auth-implementation/SKILL.md`    |
| Real-time             | API Gateway WebSocket                   | `skills/realtime-features/SKILL.md`      |
| AI                    | Anthropic SDK directly (no LangChain)   | `skills/ai-features/SKILL.md`            |
| Error tracking        | CloudWatch only (Sentry deferred)       | `skills/project-conventions/SKILL.md`    |
| File naming           | `NewFile.tsx` / `newFile.ts`            | `skills/code-quality-standards/SKILL.md` |
| Max file size         | 300 lines                               | `skills/code-quality-standards/SKILL.md` |
| Repo structure        | `frontend/` + `backend/`, no workspaces | `skills/project-conventions/SKILL.md`    |

### Anti-patterns (NEVER use)

See `skills/project-conventions/SKILL.md` Anti-Patterns table. Quick list:

- Stripe, Clerk, NextAuth, Prisma, Drizzle, Postgres, Mongo, Next.js API routes, Vercel, Secrets Manager, KMS (for our use case), Sentry/Datadog (for now), LangChain, bcrypt, Express on EC2, Pusher/Ably/Socket.IO, Twilio/SendGrid, Cloudinary, localStorage for tokens, npm workspaces, shared types package, `<div>` for everything, `any`, `@ts-ignore`, files >300 lines, `console.log` in commits

---

## How Claude CLI should behave

**Before any code:**

1. Read `docs/PLAN.md` (this file)
2. Identify current sprint
3. Read every skill listed for that sprint
4. Read every spec listed for that sprint
5. Confirm understanding back to you in 3-5 sentences before writing code

**During code:**

- Stay strictly within the current sprint's scope
- If a decision feels ambiguous, stop and ask — don't guess
- Run TypeScript + ESLint check before declaring task done
- Write tests in-sprint, never "later"

**End of session:**

- Update this file's Status Tracker checkbox
- Commit using Conventional Commits format
- Push

**If Claude CLI drifts:**

> "You drifted. Re-read `docs/PLAN.md` and `skills/project-conventions/SKILL.md`. Tell me which sprint we're on, what skills you've read, and what you got wrong. Then resume."

---

## Open items / things to decide later

- **Sentry / observability beyond CloudWatch** — revisit at 100+ users
- **Search engine upgrade (OpenSearch)** — revisit when DDB `_search` filter slows down (~5K items per workspace)
- **KMS for credentials** — revisit at 200+ workspaces
- **Background sync / offline-first** — PWA v1.5 features deferred
- **Public API for partners** — post-launch
- **Mobile native apps** — not in v1 plan; PWA covers it

---

_End of PLAN.md_
