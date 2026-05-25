---
name: testing-discipline
description: Testing patterns, acceptance criteria workflow, and "done" definition for this sales OS. Use this skill whenever the user mentions tests, testing, QA, verification, acceptance, "is this done", "ready to ship", or before considering ANY feature complete. Trigger this skill at the end of every feature build to walk through the acceptance criteria checklist. Tests must use strict TypeScript (no `any`), test cross-workspace isolation aggressively, test that the logger masks sensitive fields, and follow the same file naming as source (NewFile.test.tsx, newFile.test.ts).
---

# Testing & "Done" Discipline

Tests are the contract. "Done" has a checklist.

**Read `project-conventions` and `code-quality-standards` first.**

## What to Test (Priority Order)

1. **Workspace isolation** — every endpoint, every query (#1 invariant)
2. **Authentication / authorization** — role gates, superadmin gates, tier gates
3. **Logger masking** — sensitive fields auto-redact in logs
4. **Critical business logic** — pricing, quotas, billing webhooks, AI cost tracking
5. **Edge cases** — empty inputs, oversized inputs, malformed inputs, concurrent updates
6. **Happy path E2E** — top 5 user flows clickable end-to-end

What NOT to test heavily:
- ❌ Third-party library internals (Anthropic SDK, AWS SDK)
- ❌ Type definitions (TS already validates)
- ❌ Visual rendering (snapshot tests rot fast)
- ❌ React internals (re-renders, etc.)

## Test Framework Stack

| Layer | Tool |
|-------|------|
| Unit | `vitest` |
| Integration (DDB) | `vitest` + `dynamodb-local` (Docker) |
| Component | `vitest` + `@testing-library/react` |
| E2E | `playwright` (top 5 flows only) |
| Linting | `eslint` |
| Formatting | `prettier` |

## File Naming for Tests

Same casing as source + `.test.ts(x)`. Co-located.

```
features/deals/
├── deal.service.ts
├── deal.service.test.ts
├── deal.repository.ts
└── deal.repository.test.ts

components/
├── DealCard.tsx
└── DealCard.test.tsx
```

Test files exempt from 300-line cap *if needed*, but prefer splitting by `describe` block. ESLint:
```json
"overrides": [
  { "files": ["**/*.test.ts", "**/*.test.tsx"], "rules": { "max-lines": ["error", { "max": 400 }] } }
]
```

## Strict TS in Tests Too

`any` and `@ts-ignore` are banned in tests. No exceptions.

```typescript
// ❌
const result = await dealService.create({} as any, { name: 'test' } as any);

// ✅
const ctx: AuthContext = { userId: 'usr_test', workspaceId: 'ws_test', role: 'owner', tier: 'pro', sessionId: 'sess_test', isSuperAdmin: false };
const result = await dealService.create(ctx, { name: 'test' });
```

Use test factories (see below) to keep test code clean without escape hatches.

## Vitest Setup

```typescript
// backend/vitest.config.ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    globals: false,
    environment: 'node',
    setupFiles: ['./test/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      thresholds: { lines: 70, functions: 70, branches: 60, statements: 70 },
    },
  },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
});
```

```typescript
// backend/test/setup.ts
process.env.STAGE = 'test';
process.env.MAIN_TABLE = 'test-table';
process.env.EVENT_BUS_NAME = 'test-bus';
process.env.WS_API_ENDPOINT = 'https://test-ws.example';
process.env.JWT_PRIVATE_KEY = 'test-private-key';
process.env.JWT_PUBLIC_KEY = 'test-public-key';
process.env.MASTER_ENCRYPTION_KEY = Buffer.alloc(32, 1).toString('base64');
process.env.ANTHROPIC_API_KEY = 'sk-ant-test';
process.env.DODO_API_KEY = 'test';
process.env.DODO_WEBHOOK_SECRET = 'test';
process.env.DEEPGRAM_API_KEY = 'test';
process.env.VAPID_PRIVATE_KEY = 'test';
process.env.VAPID_SUBJECT = 'mailto:test@example.com';
process.env.SUPERADMIN_USER_IDS = 'usr_test_superadmin';
process.env.APP_URL = 'https://app.example.com';
process.env.API_URL = 'https://api.example.com';
```

## Test Factories

Build typed factories so tests stay clean:

```typescript
// backend/test/factories.ts
import { ulid } from 'ulid';
import type { AuthContext } from '@/features/auth/auth.types';
import type { Deal } from '@/features/deals/deal.types';

export function makeAuthContext(overrides: Partial<AuthContext> = {}): AuthContext {
  return {
    userId: `usr_${ulid()}`,
    workspaceId: `ws_${ulid()}`,
    role: 'owner',
    tier: 'pro',
    sessionId: `sess_${ulid()}`,
    isSuperAdmin: false,
    ...overrides,
  };
}

export function makeDeal(overrides: Partial<Deal> = {}): Deal {
  const id = `deal_${ulid()}`;
  return {
    id,
    workspaceId: `ws_${ulid()}`,
    ownerId: `usr_${ulid()}`,
    name: 'Test Deal',
    stage: 'discovery',
    status: 'open',
    source: 'manual',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
}
```

## Workspace Isolation Tests (Most Important)

Every multi-tenant endpoint MUST have one:

```typescript
// backend/src/features/deals/deal.service.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { dealService } from './deal.service';
import { makeAuthContext } from '@/test/factories';
import { NotFoundError } from '@/lib/errors';

describe('dealService', () => {
  describe('cross-workspace isolation', () => {
    it('cannot access deal from another workspace', async () => {
      const ctx1 = makeAuthContext({ workspaceId: 'ws_1' });
      const ctx2 = makeAuthContext({ workspaceId: 'ws_2' });
      
      const deal = await dealService.create(ctx1, { name: 'Acme', stage: 'discovery' });
      
      // From workspace 1 — should succeed
      const found = await dealService.get(ctx1, deal.id);
      expect(found.id).toBe(deal.id);
      
      // From workspace 2 — should NOT find it
      await expect(dealService.get(ctx2, deal.id)).rejects.toThrow(NotFoundError);
    });
    
    it('list never includes deals from other workspaces', async () => {
      const ctx1 = makeAuthContext({ workspaceId: 'ws_1' });
      const ctx2 = makeAuthContext({ workspaceId: 'ws_2' });
      
      await dealService.create(ctx1, { name: 'Workspace 1 Deal', stage: 'discovery' });
      await dealService.create(ctx2, { name: 'Workspace 2 Deal', stage: 'discovery' });
      
      const list1 = await dealService.list(ctx1, {});
      expect(list1.items.every(d => d.workspaceId === 'ws_1')).toBe(true);
      expect(list1.items.some(d => d.name === 'Workspace 2 Deal')).toBe(false);
    });
    
    it('update returns NotFoundError if deal belongs to other workspace', async () => {
      const ctx1 = makeAuthContext({ workspaceId: 'ws_1' });
      const ctx2 = makeAuthContext({ workspaceId: 'ws_2' });
      
      const deal = await dealService.create(ctx1, { name: 'X', stage: 'discovery' });
      
      await expect(dealService.update(ctx2, deal.id, { stage: 'won' })).rejects.toThrow(NotFoundError);
    });
  });
});
```

## Logger Masking Tests

Verify sensitive fields are redacted:

```typescript
// backend/src/lib/logger.test.ts
import { describe, it, expect, vi } from 'vitest';
import { logger } from './logger';

describe('logger masking', () => {
  it('redacts password fields', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    logger.info('Login attempt', { email: 'test@example.com', password: 'secret123' });
    
    const logged = spy.mock.calls[0][0] as string;
    expect(logged).not.toContain('secret123');
    expect(logged).toContain('[REDACTED]');
    spy.mockRestore();
  });
  
  it('partially masks emails', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    logger.info('User created', { email: 'jonathan@example.com' });
    
    const logged = spy.mock.calls[0][0] as string;
    expect(logged).toContain('jo***@example.com');
    expect(logged).not.toContain('jonathan@example.com');
    spy.mockRestore();
  });
  
  it('redacts nested sensitive fields', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    logger.info('Request', { auth: { token: 'eyJhbGc...', refreshToken: 'abc123' } });
    
    const logged = spy.mock.calls[0][0] as string;
    expect(logged).not.toContain('eyJhbGc');
    expect(logged).not.toContain('abc123');
    spy.mockRestore();
  });
  
  it('masks credit card numbers', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    logger.info('Payment', { cardNumber: '4242 4242 4242 4242' });
    
    const logged = spy.mock.calls[0][0] as string;
    expect(logged).toContain('**** **** **** 4242');
    expect(logged).not.toContain('4242 4242 4242 4242');
    spy.mockRestore();
  });
});
```

## Authentication / Authorization Tests

```typescript
describe('admin endpoints', () => {
  it('rejects non-superadmin user', async () => {
    const ctx = makeAuthContext({ isSuperAdmin: false });
    await expect(adminService.listWorkspaces(ctx)).rejects.toThrow(AuthorizationError);
  });
  
  it('allows superadmin access', async () => {
    const ctx = makeAuthContext({ isSuperAdmin: true });
    const result = await adminService.listWorkspaces(ctx);
    expect(result.items).toBeDefined();
  });
});

describe('tier gating', () => {
  it('rejects AI proposal on free tier', async () => {
    const ctx = makeAuthContext({ tier: 'free' });
    await expect(proposalService.generateWithAi(ctx, {})).rejects.toThrow(TierLimitError);
  });
  
  it('rejects AI proposal when monthly quota hit', async () => {
    const ctx = makeAuthContext({ tier: 'solo' });
    // Pre-fill quota
    for (let i = 0; i < 25; i++) await proposalService.generateWithAi(ctx, {});
    await expect(proposalService.generateWithAi(ctx, {})).rejects.toThrow(TierLimitError);
  });
});
```

## Crypto Tests

```typescript
// backend/src/lib/crypto.test.ts
import { describe, it, expect } from 'vitest';
import { encrypt, decrypt } from './crypto';

describe('crypto', () => {
  it('round-trips arbitrary strings', () => {
    const inputs = ['', 'short', 'a'.repeat(10000), '日本語', 'with\nnewlines'];
    for (const input of inputs) {
      expect(decrypt(encrypt(input))).toBe(input);
    }
  });
  
  it('produces different ciphertext for same plaintext (IV randomness)', () => {
    const a = encrypt('hello');
    const b = encrypt('hello');
    expect(a).not.toBe(b);
    expect(decrypt(a)).toBe('hello');
    expect(decrypt(b)).toBe('hello');
  });
  
  it('fails to decrypt tampered ciphertext', () => {
    const ciphertext = encrypt('secret');
    const tampered = ciphertext.slice(0, -2) + 'AA';
    expect(() => decrypt(tampered)).toThrow();
  });
});
```

## Component Tests (Frontend)

Light-touch — test behavior, not appearance.

```tsx
// frontend/src/components/DealCard.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DealCard from './DealCard';
import { makeDeal } from '@/test/factories';

describe('DealCard', () => {
  it('shows deal name', () => {
    render(<DealCard deal={makeDeal({ name: 'Acme Corp' })} />);
    expect(screen.getByText('Acme Corp')).toBeInTheDocument();
  });
  
  it('calls onSelect when clicked', async () => {
    const onSelect = vi.fn();
    const deal = makeDeal();
    render(<DealCard deal={deal} onSelect={onSelect} />);
    await userEvent.click(screen.getByRole('article'));
    expect(onSelect).toHaveBeenCalledWith(deal.id);
  });
});
```

Don't snapshot test. Don't test "the right CSS class was applied". Test "the user can do X".

## E2E Tests (Top 5 Flows Only)

`playwright` covers critical user paths. Run on CI but not blocking; review failures manually.

1. Signup → verify email → onboarding → create first deal
2. Login (regular user) → land on /dashboard
3. Login (superadmin) → land on /admin
4. Create proposal → preview → send → recipient opens
5. Connect Gmail → IMAP poll → email becomes deal

```typescript
// e2e/login.spec.ts
import { test, expect } from '@playwright/test';

test('regular user lands on /dashboard', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('user@example.com');
  await page.getByLabel('Password').fill('password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
});

test('superadmin lands on /admin', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill('adminpass123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin/);
});
```

## Acceptance Criteria Checklist

Before considering ANY feature "done":

### Functional
- [ ] All acceptance criteria from feature spec pass (manually verified)
- [ ] Happy path works end-to-end (clicked through)
- [ ] All error states handled (network failures, invalid input, missing data)
- [ ] All empty states handled
- [ ] All loading states handled (skeletons)
- [ ] Mobile responsive (tested at 320px width)
- [ ] PWA works (installable, offline fallback, push works if applicable)

### Security
- [ ] Workspace isolation tested (other workspace cannot access)
- [ ] Auth required on protected endpoints
- [ ] Tier gating enforced (free user can't access pro feature)
- [ ] Input validated with Zod
- [ ] Rate limited if exposed
- [ ] Sensitive fields auto-masked in logs (test passes)
- [ ] Superadmin endpoints require `isSuperAdmin: true`

### Data
- [ ] DDB writes succeed; reads return correct shape
- [ ] No `Scan` operations
- [ ] Workspace scoping on every query
- [ ] DDB items stripped of `PK`/`SK`/`_search`/`GSI*` before response
- [ ] `_search` field populated for searchable entities
- [ ] TTL set on auto-expiring items

### Code Quality
- [ ] No `any` types
- [ ] No `@ts-ignore`
- [ ] No files >300 lines
- [ ] No raw text in `<div>`/`<span>` (use Typography)
- [ ] Semantic HTML elements
- [ ] No `console.log` (use `logger`)
- [ ] No magic strings (use constants)
- [ ] ESLint passes (no warnings)
- [ ] TypeScript compiles (no errors)
- [ ] Imports follow order convention

### Testing
- [ ] Unit tests for service logic
- [ ] Integration test for repository (workspace isolation)
- [ ] At least one test for sensitive-field masking if logger is touched
- [ ] All tests pass (`npm test`)
- [ ] Coverage thresholds met

### Performance
- [ ] API endpoint p95 <500ms (excl. AI)
- [ ] FCP <1.5s on 3G
- [ ] No N+1 DDB queries

### Real-time (if applicable)
- [ ] WebSocket subscription works
- [ ] Event broadcasts to right channels
- [ ] Reconnect works
- [ ] Replay log captures the event

### Logging & Observability
- [ ] Key events emit `logger.info`
- [ ] Errors emit `logger.error` with context
- [ ] Sensitive fields not present in logs (test or manual verify)

### Documentation
- [ ] Feature spec updated if behavior changed
- [ ] API contract documented if endpoints added
- [ ] CHANGELOG.md updated (if maintained)
- [ ] Commit messages follow Conventional Commits

### Deployment
- [ ] Env vars added to GH Actions secrets (if new)
- [ ] Amplify env vars updated (if frontend env added)
- [ ] Migration script run (if DDB schema changes — usually backfill, since DDB is schemaless)
- [ ] Smoke tested on staging before prod

## Manual Test Workflow

Before declaring done:

1. **Happy path:** click through as a new user
2. **Workspace switch:** verify data scopes correctly
3. **Role switch:** member vs owner, regular vs superadmin
4. **Network failure:** offline, slow 3G
5. **Multi-device:** desktop + mobile simultaneously (real-time updates)
6. **PWA install:** install, launch, verify it works
7. **Refresh:** reload page mid-action; nothing breaks

## CI Pipeline

`.github/workflows/ci.yml`:

```yaml
name: CI
on:
  pull_request:
    branches: [main]

jobs:
  backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - working-directory: backend
        run: |
          npm ci
          npm run typecheck
          npm run lint
          npm test
  
  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - working-directory: frontend
        run: |
          npm ci
          npm run typecheck
          npm run lint
          npm test
          npm run build
```

## When to Skip Tests

- Spike / prototype that will be thrown away — don't test
- Pure UI tweaks (no logic) — don't test
- Integration with mocked third-party (the mock IS the test) — don't test

When to require tests:
- New service method
- New repository method
- New auth middleware
- New webhook handler
- New scheduled job
- Anything touching money, tier, or auth

## Test Data Cleanup

Use `dynamodb-local` (Docker) and reset between test files. Or use a `test-` prefix on PK so cleanup is trivial:

```typescript
// test/teardown.ts
afterEach(async () => {
  // Query all items with PK like `WS#ws_test_*` and delete
});
```

## Common Drift Points

- **Tests using `any` to bypass typing** — fix the factory instead
- **Tests not checking workspace isolation** — biggest security gap
- **Snapshot tests** — rot fast; test behavior instead
- **Mocking everything** — at some point you're testing your mocks
- **Tests dependent on order** — each test must be runnable in isolation
- **`expect(true).toBe(true)` placeholders** — delete
- **No teardown** — flaky tests
- **CI not blocking on test failures** — defeats the purpose
- **Coverage worship** — 70% solid > 95% with `toBeDefined()` assertions
