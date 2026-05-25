---
name: code-quality-standards
description: Code quality standards for this sales OS — file naming, file size limits, TypeScript strict mode, Typography component, semantic HTML, modular/reusable code, naming conventions, comments, magic strings. Use this skill EVERY time you create or edit ANY file. It enforces the non-negotiables: NewFile.tsx for components, newFile.ts for non-components, 300-line max per file, NO `any` types, NO `@ts-ignore`, semantic HTML (`<article>`, `<section>`, `<nav>`, etc.) over raw `<div>`, the Typography component over raw text in `<div>`/`<span>`. Trigger this skill alongside `project-conventions` at the start of every coding task. These rules are checked in CI; violations block merge.
---

# Code Quality Standards

These are non-negotiable. CI enforces them; violations block merge.

**Read `project-conventions` alongside this skill.** They're the two foundational skills.

## File Naming

### Components (React `.tsx`)
**PascalCase**, matching the default export.

```
✅ DealCard.tsx          → export default function DealCard()
✅ PipelineKanban.tsx    → export default function PipelineKanban()
✅ Typography.tsx        → export default function Typography()

❌ dealCard.tsx          (camelCase — wrong for components)
❌ deal-card.tsx         (kebab-case — wrong)
❌ deal_card.tsx         (snake_case — wrong)
```

### Non-Component TS files (`.ts`)
**camelCase**, matching the primary named export when applicable.

```
✅ apiClient.ts          → export const apiClient
✅ dealService.ts        → export const dealService
✅ formatCurrency.ts     → export function formatCurrency()
✅ useDeals.ts           → export function useDeals()

❌ ApiClient.ts          (PascalCase — wrong for non-components)
❌ api-client.ts         (kebab-case — wrong)
❌ api_client.ts         (snake_case — wrong)
```

### Test files
Co-located, same casing as source + `.test.ts`/`.test.tsx`:

```
DealCard.tsx + DealCard.test.tsx
dealService.ts + dealService.test.ts
```

### Folders
**kebab-case**:
```
✅ features/deal-pipeline/
✅ components/proposal-editor/
✅ lib/aws-clients/

❌ features/DealPipeline/   (wrong)
❌ features/dealPipeline/   (wrong)
```

### Types / Interfaces (inside files)
**PascalCase** for the type itself; **PascalCase + `Props` suffix** for component props:

```typescript
export interface Deal { ... }
export interface DealCardProps { ... }
export type DealStage = 'discovery' | 'proposal' | 'won' | 'lost';
```

### Constants
**SCREAMING_SNAKE_CASE** for top-level constants; `as const` for objects.

```typescript
export const MAX_DEALS_FREE_TIER = 3;
export const HTTP_STATUS = { OK: 200, CREATED: 201, ... } as const;
```

## File Size: Max 300 Lines

**Hard cap: 300 lines per file** (including blank lines and comments).

If you're approaching 300 lines, split. ESLint rule enforces:

```json
// .eslintrc.json
"rules": {
  "max-lines": ["error", { "max": 300, "skipBlankLines": false, "skipComments": false }]
}
```

### How to split

**Components growing past 300 lines** — almost always means sub-components are hiding inside:

```tsx
// ❌ DealDetail.tsx — 480 lines
function DealDetail() {
  // ... DealHeader inline (60 lines)
  // ... DealValueEditor inline (80 lines)
  // ... DealTimeline inline (120 lines)
  // ... DealActions inline (90 lines)
  // ... main render (40 lines)
}

// ✅ Split into separate files
// DealDetail.tsx                (90 lines — composition)
// DealHeader.tsx                (60 lines)
// DealValueEditor.tsx           (80 lines)
// DealTimeline.tsx              (120 lines)
// DealActions.tsx               (90 lines)
```

**Service files growing past 300 lines** — split by responsibility:

```
// ❌ dealService.ts — 450 lines (CRUD + AI + sync + reporting)

// ✅ Split by concern
// dealService.ts                (140 lines — CRUD)
// dealAiService.ts              (130 lines — AI-related)
// dealSyncService.ts            (90 lines — external sync)
// dealReportingService.ts       (80 lines — analytics)
```

### Exceptions

- **Auto-generated files** (e.g., GraphQL types) — exempt; add `/* eslint-disable max-lines */`
- **Test files** — same 300-line cap; split by describe block if needed
- **Skill/docs files** — exempt (these aren't code)

## TypeScript: Strict Mode, No Escapes

### tsconfig.json (both frontend and backend)

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",       // or "node" for backend
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "strictFunctionTypes": true,
    "strictBindCallApply": true,
    "strictPropertyInitialization": true,
    "noImplicitThis": true,
    "alwaysStrict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitReturns": true,
    "noFallthroughCasesInSwitch": true,
    "noImplicitOverride": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "exactOptionalPropertyTypes": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  }
}
```

### Banned

- ❌ `any` — use `unknown` + type narrowing
- ❌ `@ts-ignore` — never (use `@ts-expect-error` with reason ONLY if truly unavoidable)
- ❌ `@ts-nocheck` — never
- ❌ `as any` — use proper type assertions: `as Deal`, or fix the type
- ❌ `Function` type — use `() => void` or specific signature
- ❌ `Object` type — use `Record<string, unknown>` or specific shape
- ❌ `!` non-null assertion — use proper narrowing or runtime check

### Allowed escape hatches (rare)

```typescript
// @ts-expect-error — third-party lib has wrong types in @types/foo@1.2.3, fixed in upcoming PR
const x = thirdParty.brokenMethod();

// Acceptable: unknown + narrowing
function handle(input: unknown) {
  if (typeof input === 'string') {
    // input is string here — safe
  }
}

// Acceptable: type assertion to a known correct type with comment
const parsed = JSON.parse(text) as DealPayload; // validated by Zod next line
DealPayloadSchema.parse(parsed);
```

### Discriminated unions over optional fields

```typescript
// ❌ Vague
interface Result { success: boolean; data?: Deal; error?: string; }

// ✅ Discriminated
type Result =
  | { success: true; data: Deal }
  | { success: false; error: string };
```

### Branded IDs

Prevent passing the wrong ID type:

```typescript
type DealId = string & { readonly __brand: 'DealId' };
type UserId = string & { readonly __brand: 'UserId' };

function dealId(s: string): DealId { return s as DealId; }
function userId(s: string): UserId { return s as UserId; }

function getDeal(id: DealId) { ... }

const did = dealId('deal_01H8...');
const uid = userId('usr_01H8...');

getDeal(did);  // ✅
getDeal(uid);  // ❌ Type error
```

Use selectively — for IDs that get passed around a lot.

## Semantic HTML

**Use semantic elements over `<div>` whenever a more meaningful element fits.**

### Page structure

```tsx
// ✅ Semantic
<main>
  <header>
    <h1>Pipeline</h1>
    <nav aria-label="Pipeline views">
      <button>Kanban</button>
      <button>List</button>
    </nav>
  </header>
  <section aria-label="Active deals">
    <article aria-labelledby="deal-1-title">
      <h2 id="deal-1-title">Acme Corp</h2>
      ...
    </article>
  </section>
</main>

// ❌ Soup of divs
<div>
  <div>
    <div>Pipeline</div>
    <div>
      <div>Kanban</div>
      <div>List</div>
    </div>
  </div>
  <div>
    <div>
      <div>Acme Corp</div>
      ...
    </div>
  </div>
</div>
```

### Element guide

| Use | When |
|-----|------|
| `<main>` | Single per page; main content |
| `<header>` | Page/section/article header |
| `<footer>` | Page/section/article footer |
| `<nav>` | Navigation links |
| `<article>` | Self-contained content (a deal card, a proposal preview) |
| `<section>` | Thematically grouped content (a panel, a tab) |
| `<aside>` | Tangentially related (sidebar info, callouts) |
| `<figure>` + `<figcaption>` | Images/charts with captions |
| `<dialog>` | Modal dialogs (use Radix `<Dialog>` underneath) |
| `<details>` + `<summary>` | Native accordions |
| `<address>` | Contact info |
| `<time>` datetime="..." | Dates/times — improves SEO + a11y |
| `<button>` | Anything clickable that's not navigation |
| `<a>` | Navigation only — never with `onClick` |
| `<ol>` / `<ul>` / `<li>` | Lists (always, never `<div>` lists) |
| `<dl>` / `<dt>` / `<dd>` | Key-value lists (definitions) |
| `<table>` / `<thead>` / `<tbody>` | Tabular data only — never for layout |

### When `<div>` IS the right answer

- Pure layout containers (flex/grid wrappers with no semantic meaning)
- Visual styling concerns only (gradient backgrounds, decorative containers)

If unsure, ask: "If I removed the CSS, would this element still represent meaningful structure?" If yes → semantic element. If no → `<div>`.

## Typography Component

**Never put raw text in `<div>` or `<span>`.** Use `<Typography>`.

### Why
- Consistent type scale across the app
- One place to change body/heading/caption styles
- Forces semantic intent (this is a body, this is a caption, etc.)
- Easier theming

### Typography component

```tsx
// frontend/src/components/Typography.tsx
import { cn } from '@/lib/cn';
import { type HTMLAttributes, type ElementType } from 'react';

type Variant = 
  | 'displayXl' | 'displayLg' | 'displayMd'
  | 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
  | 'bodyLg' | 'bodyMd' | 'bodySm' | 'bodyXs'
  | 'caption' | 'overline' | 'label' | 'code';

interface TypographyProps extends HTMLAttributes<HTMLElement> {
  variant?: Variant;
  as?: ElementType;
  truncate?: boolean;
}

const variantClasses: Record<Variant, string> = {
  displayXl:  'text-5xl font-bold tracking-tight',
  displayLg:  'text-4xl font-bold tracking-tight',
  displayMd:  'text-3xl font-semibold tracking-tight',
  h1:         'text-2xl font-semibold',
  h2:         'text-xl font-semibold',
  h3:         'text-lg font-semibold',
  h4:         'text-base font-semibold',
  h5:         'text-sm font-semibold',
  h6:         'text-xs font-semibold uppercase tracking-wide',
  bodyLg:     'text-lg leading-relaxed',
  bodyMd:     'text-base leading-relaxed',
  bodySm:     'text-sm leading-relaxed',
  bodyXs:     'text-xs leading-relaxed',
  caption:    'text-xs text-slate-600',
  overline:   'text-xs uppercase tracking-wider font-medium text-slate-500',
  label:      'text-sm font-medium',
  code:       'font-mono text-sm bg-slate-100 px-1 py-0.5 rounded',
};

const defaultElement: Record<Variant, ElementType> = {
  displayXl: 'h1', displayLg: 'h1', displayMd: 'h1',
  h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', h5: 'h5', h6: 'h6',
  bodyLg: 'p', bodyMd: 'p', bodySm: 'p', bodyXs: 'p',
  caption: 'span', overline: 'span', label: 'span', code: 'code',
};

export default function Typography({
  variant = 'bodyMd',
  as,
  truncate,
  className,
  children,
  ...rest
}: TypographyProps) {
  const Element = as ?? defaultElement[variant];
  return (
    <Element
      className={cn(
        variantClasses[variant],
        truncate && 'truncate',
        className
      )}
      {...rest}
    >
      {children}
    </Element>
  );
}
```

### Usage

```tsx
// ✅ Use Typography
<Typography variant="h2">Deals</Typography>
<Typography variant="bodyMd">{deal.description}</Typography>
<Typography variant="caption">Last updated 2 days ago</Typography>
<Typography variant="label" as="label" htmlFor="email">Email</Typography>

// ❌ Don't put raw text in div/span
<div className="text-xl font-semibold">Deals</div>
<span className="text-sm text-slate-600">Last updated 2 days ago</span>
```

### Exceptions

- Form input labels — use `<label>` directly (or `Typography as="label"`)
- `<button>` text — fine inline, but for consistent button typography use a `<Button>` component
- Single-character icons/symbols where typography doesn't apply

## Modular & Reusable Code

### Plan before coding

Before writing a new component/service, ask:
1. Is there an existing component/util that fits? Use it.
2. Is this component reused in 2+ places? Promote to `components/` or `lib/`.
3. Is this logic reused across features? Extract to `lib/` or shared utility.

### Avoid premature abstraction

**Don't generalize on first use. Generalize on third.**

```tsx
// Use 1: just write it
function DealStatusBadge({ status }: { status: DealStatus }) { ... }

// Use 2: still fine, maybe duplicate
function ProposalStatusBadge({ status }: { status: ProposalStatus }) { ... }

// Use 3: NOW extract
function StatusBadge<T extends string>({ value, variants }: { value: T; variants: Record<T, BadgeStyle> }) { ... }
```

Three uses ≠ exactly three; use judgment. Two uses with clear shared shape = extract. Two uses with diverging needs = duplicate.

### Component composition over prop explosion

```tsx
// ❌ 8 props, hard to extend
<Card title="X" subtitle="Y" image="..." footer="..." cta="..." badge="..." size="lg" variant="primary" />

// ✅ Compose
<Card variant="primary" size="lg">
  <Card.Image src="..." />
  <Card.Header>
    <Card.Title>X</Card.Title>
    <Card.Badge>...</Card.Badge>
  </Card.Header>
  <Card.Body>...</Card.Body>
  <Card.Footer>...</Card.Footer>
</Card>
```

### Single responsibility per file

One module, one purpose. If you'd name the file with "and" or "or" (e.g., `dealsAndProposals.ts`), split.

## Constants & Magic Strings

**No magic strings/numbers in code.**

```typescript
// ❌
if (deal.stage === 'qualified') { ... }
if (user.tier === 'pro') { ... }
setTimeout(fn, 300000);

// ✅
import { DEAL_STAGES, TIERS, DURATIONS } from '@/constants';
if (deal.stage === DEAL_STAGES.QUALIFIED) { ... }
if (user.tier === TIERS.PRO) { ... }
setTimeout(fn, DURATIONS.FIVE_MINUTES);
```

Constants files structure:
- `frontend/src/constants/index.ts` — re-exports
- `frontend/src/constants/dealStages.ts`
- `frontend/src/constants/tiers.ts`
- `frontend/src/constants/durations.ts`
- `backend/src/constants/...` (same pattern)

### `as const` for object constants

```typescript
export const DEAL_STAGES = {
  DISCOVERY: 'discovery',
  PROPOSAL: 'proposal',
  NEGOTIATION: 'negotiation',
  WON: 'won',
  LOST: 'lost',
} as const;

export type DealStage = typeof DEAL_STAGES[keyof typeof DEAL_STAGES];
// → 'discovery' | 'proposal' | 'negotiation' | 'won' | 'lost'
```

## Translation Keys (i18n)

**All user-facing strings MUST use translation keys. No hardcoded text in components.**

Library: `next-intl` — see `building-frontend` skill for full setup.

This rule covers every string a user can see:
- Button labels, link text
- Form labels, placeholders, validation and error messages
- Page titles, headings, descriptions
- Empty state titles and descriptions
- Toast and notification messages
- Tooltip and ARIA label text

```tsx
// ❌ Hardcoded — NEVER
<button>Sign in</button>
<Typography variant="h1">Pipeline</Typography>
<Typography variant="bodySm">No deals yet. Connect Gmail to get started.</Typography>
<input placeholder="Search deals..." />

// ✅ Translation key — ALWAYS
<button>{t('submit')}</button>
<Typography variant="h1">{t('title')}</Typography>
<Typography variant="bodySm">{t('emptyState.description')}</Typography>
<input placeholder={t('searchPlaceholder')} />
```

### Key naming convention

Keys are **namespaced by feature, then element**. Use camelCase segments.

```
// Feature-scoped — passed as namespace to useTranslations / getTranslations
auth.login        → title, subtitle, submit, googleButton, forgotPassword, noAccount
auth.signup       → title, submit, fields.name, fields.email, fields.password, hasAccount
pipeline          → title, newDeal, emptyState.title, emptyState.description
pipeline.kanban   → columnValueLabel, daysInStage, lastActivity
deals.detail      → notes.placeholder, timeline.addNote, ai.suggest, markWon, markLost

// Shared across features — always prefer common over duplicating
common.actions    → save, cancel, delete, edit, confirm, back, close, retry, done
common.errors     → generic, network, unauthorized, notFound, validationFailed
common.states     → loading, saving, saved, empty, error
```

### File structure

```
frontend/
└── messages/
    └── en.json   # English only in v1 — other languages added via new file (never code change)
```

```json
{
  "auth": {
    "login": {
      "title": "Welcome back",
      "subtitle": "Sign in to your Salesler account",
      "submit": "Sign in",
      "googleButton": "Continue with Google",
      "forgotPassword": "Forgot password?",
      "noAccount": "Don't have an account?"
    }
  },
  "common": {
    "actions": {
      "save": "Save",
      "cancel": "Cancel",
      "delete": "Delete",
      "edit": "Edit",
      "confirm": "Confirm",
      "back": "Back",
      "close": "Close",
      "retry": "Try again"
    },
    "errors": {
      "generic": "Something went wrong. Please try again.",
      "network": "Connection error. Check your internet.",
      "unauthorized": "You don't have permission to do this."
    }
  }
}
```

### Dynamic strings

```tsx
// ❌ Never build strings from parts
const msg = 'Deal ' + status;
<Typography>{`${count} deals found`}</Typography>

// ✅ ICU message format in next-intl
<Typography>{t('dealsFound', { count })}</Typography>
// en.json: "dealsFound": "{count, plural, =0 {No deals} one {# deal} other {# deals}} found"

// ✅ Typed key lookup for dynamic states
const msg = t(`dealStatus.${status}` as const); // status is a typed union
```

---

## Comments

**Comments explain "why," not "what."** Code shows what.

```typescript
// ❌ Restates the code
// Increment count by 1
count++;

// ✅ Explains why
// Dodo bills add-on seats per-event; we count terminated trials separately for cohort analysis
addOnEventCount++;
```

### When to comment

- Non-obvious business logic ("we round up to the next minute because Deepgram bills per-minute")
- Workarounds for external bugs ("Anthropic SDK quirk: cache_creation_input_tokens is 0 on first call")
- Trade-offs you accepted ("polling instead of webhook because IMAP doesn't support push")
- Public API of a module (JSDoc on exported functions in `lib/`)

### When NOT to comment

- Self-explanatory code
- TODO without context (use git issues instead — or include date + ticket number: `// TODO(2026-06-15, OPS-42): handle ...`)
- Commented-out code (delete it; git has history)

## Logging Rules

- ❌ Never `console.log` in committed code
- ❌ Never log full request/response bodies blindly — pass through the logger (which masks)
- ❌ Never log `error` objects directly — extract `error.message` and `error.code` through the logger
- ✅ Use `logger.debug/info/warn/error`
- ✅ Pass structured data as second arg, not stringified into message

```typescript
// ✅
logger.info('Deal created', { dealId, workspaceId, userId });

// ❌
logger.info(`Deal created ${JSON.stringify(deal)}`);
console.log('debug', deal);
```

See `building-backend` skill for the logger implementation and masking rules.

## Imports

### Order (ESLint enforces)
1. Node built-ins (`fs`, `crypto`)
2. External packages (`react`, `express`, `zod`)
3. Internal absolute imports (`@/lib/...`, `@/features/...`)
4. Relative imports (`./util`, `../types`)
5. Type-only imports last in their group

### Absolute paths via `@/` alias

```typescript
// ✅
import { logger } from '@/lib/logger';
import { dealService } from '@/features/deals/dealService';

// ❌ Brittle
import { logger } from '../../../lib/logger';
```

### Named imports preferred

```typescript
// ✅
import { dealService } from '@/features/deals/dealService';

// ❌ unless it's the convention (e.g., React default)
import dealServiceDefault from '@/features/deals/dealService';
```

## Conventional Commits

```
feat: add proposal e-sign flow
fix: prevent cross-workspace deal access in get-by-id
chore: bump @anthropic-ai/sdk to 0.30.2
refactor: extract deal status badge into shared component
docs: clarify IMAP polling cadence in feature 04
test: add cross-workspace isolation tests for deal service
```

Scope optional: `feat(billing): ...`. Breaking change: `feat!: ...` or `BREAKING CHANGE:` in body.

## ESLint Rules (Enforced)

`.eslintrc.json` at root of each project:

```json
{
  "extends": ["next/core-web-vitals", "@typescript-eslint/recommended", "prettier"],
  "rules": {
    "max-lines": ["error", { "max": 300, "skipBlankLines": false, "skipComments": false }],
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }],
    "@typescript-eslint/consistent-type-imports": "error",
    "@typescript-eslint/no-non-null-assertion": "error",
    "no-console": ["error", { "allow": ["warn", "error"] }],
    "import/order": ["error", { "newlines-between": "always" }],
    "react/jsx-no-leaked-render": "error"
  }
}
```

Plus `prettier` for formatting (no debate — config in `.prettierrc`).

## Pre-Commit Hooks

```json
// package.json
"husky": {
  "hooks": {
    "pre-commit": "lint-staged",
    "pre-push": "npm run typecheck && npm test"
  }
},
"lint-staged": {
  "*.{ts,tsx}": ["eslint --max-warnings 0", "prettier --write"]
}
```

## Common Drift Points

- **`<div className="text-lg font-semibold">Hi</div>`** — should be `<Typography variant="h3">Hi</Typography>` or `<h3>`
- **`<div>` lists** — use `<ul>` + `<li>`
- **`<a onClick>`** — use `<button>` (a is for navigation only)
- **`as any` to silence TS** — fix the type instead
- **File hitting 280 lines, "I'll split later"** — split now or you'll forget
- **Magic string in business logic** — extract to constants
- **`console.log` "for debugging"** — never commit; use `logger.debug`
- **kebab-case React files** — wrong; PascalCase for components

## When in Doubt

Default to:
- Smaller files
- More semantic HTML
- Stricter types
- Fewer abstractions
- More explicit naming
