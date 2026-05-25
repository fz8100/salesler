---
name: building-frontend
description: Patterns for building the Next.js frontend deployed to AWS Amplify, including PWA setup, superadmin routing, and FE logger. Use this skill whenever the user asks to build a page, screen, component, form, modal, layout, navigation, or any UI element. Also use for service workers, manifests, push notifications, install prompts, state management, data fetching, hooks, accessibility, mobile responsiveness, or anything related to React or PWA. Trigger this skill even for "small" frontend changes — Amplify env vars, PWA caching, Typography component, and semantic HTML conventions all need attention.
---

# Building the Frontend

Next.js (latest) + Tailwind CSS + TypeScript, deployed to **AWS Amplify**. PWA from day 1. The frontend lives in `frontend/` at the repo root.

**Read `project-conventions` and `code-quality-standards` first.** This skill assumes you know the stack, naming rules, and Typography component.

## Critical Reminders

- ❌ No `app/api/` routes — all backend is in `backend/` (Express on Lambda)
- ❌ No Server Actions for mutations — call backend via `apiClient`
- ❌ No Vercel-specific features — we're on Amplify
- ❌ No raw `<div>` for semantic content — use semantic HTML + Typography
- ✅ Always use `<Typography>` for text
- ✅ Always use semantic elements (`<main>`, `<article>`, `<nav>`, etc.)
- ✅ Component files: `PascalCase.tsx`, max 300 lines

## App Router Structure

```
frontend/src/app/
├── (auth)/                    # Route group — unauthenticated routes
│   ├── login/page.tsx
│   ├── signup/page.tsx
│   ├── forgot-password/page.tsx
│   ├── reset-password/page.tsx
│   ├── verify-email/page.tsx
│   └── layout.tsx             # Public layout
├── (app)/                     # Route group — authenticated app
│   ├── layout.tsx             # Sidebar + topbar + auth check
│   ├── dashboard/page.tsx
│   ├── pipeline/page.tsx
│   ├── deals/[id]/page.tsx
│   ├── inbox/page.tsx
│   ├── contacts/{page,[id]/page}.tsx
│   ├── proposals/{page,new/page,[id]/page}.tsx
│   └── settings/
│       ├── layout.tsx
│       └── {profile,workspace,team,integrations,billing}/page.tsx
├── (admin)/                   # Route group — superadmin only
│   ├── layout.tsx             # Verifies isSuperAdmin
│   ├── admin/page.tsx
│   ├── admin/workspaces/{page,[id]/page}.tsx
│   ├── admin/users/{page,[id]/page}.tsx
│   ├── admin/audit/page.tsx
│   └── admin/settings/page.tsx
├── proposal/[token]/page.tsx  # Public proposal viewer (no auth)
├── onboarding/page.tsx
├── invite/[token]/page.tsx
├── offline.tsx                # PWA offline fallback
├── layout.tsx                 # Root layout (fonts, theme, manifest link)
├── manifest.ts                # Web app manifest (Next.js 14+ supports this)
└── page.tsx                   # Landing — redirects to /login or /dashboard
```

## Server Components vs Client Components

**Default to Server Components.** Only `'use client'` when needed:
- `useState`, `useEffect`, `useRef`
- Event handlers
- Browser APIs (`window`, `document`)
- Hooks from libraries (SWR, React Query, Zustand)

Keep page-level files as Server Components; push `'use client'` to leaf components.

```tsx
// frontend/src/app/(app)/pipeline/page.tsx — Server Component
import PipelineView from '@/features/pipeline/PipelineView';

export default function PipelinePage() {
  return (
    <main>
      <header>
        <Typography variant="h1">Pipeline</Typography>
      </header>
      <PipelineView />  {/* Client Component — interactivity */}
    </main>
  );
}
```

## Authentication & Role-Based Redirect

`(app)/layout.tsx` and `(admin)/layout.tsx` both verify the session. Superadmin uses an extra gate.

```tsx
// frontend/src/app/(app)/layout.tsx
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');
  
  return (
    <SessionProvider session={session}>
      <Sidebar />
      <Topbar />
      <main className="flex-1">{children}</main>
    </SessionProvider>
  );
}
```

```tsx
// frontend/src/app/(admin)/layout.tsx
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/serverSession';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession();
  if (!session) redirect('/login');
  if (!session.user.isSuperAdmin) redirect('/dashboard');
  
  return (
    <SessionProvider session={session}>
      <AdminSidebar />
      <main className="flex-1">{children}</main>
    </SessionProvider>
  );
}
```

**Post-login redirect logic** lives in the login page handler:

```typescript
// frontend/src/features/auth/loginForm.ts (called from LoginForm.tsx)
const result = await apiClient.post('/auth/login', { email, password });
setSession(result.data.accessToken, result.data.user);
if (result.data.user.isSuperAdmin) {
  router.push('/admin');
} else {
  router.push('/dashboard');
}
```

Backend enforces too — see `auth-implementation` skill.

## Data Fetching: SWR

Client-side data fetching uses SWR. Reasons: stale-while-revalidate semantics align with our PWA cache strategy, optimistic updates, automatic revalidation on focus.

```tsx
'use client';
import useSWR from 'swr';
import { apiClient } from '@/lib/apiClient';

export default function PipelineView() {
  const { data, error, mutate } = useSWR('/deals', apiClient.get);
  
  if (error) return <ErrorState retry={() => mutate()} />;
  if (!data) return <PipelineSkeleton />;
  if (data.deals.length === 0) return <EmptyState />;
  
  return <PipelineKanban deals={data.deals} onMove={async (deal, stage) => {
    mutate({ deals: data.deals.map(d => d.id === deal.id ? { ...d, stage } : d) }, false);
    await apiClient.patch(`/deals/${deal.id}`, { stage });
    mutate();
  }} />;
}
```

## API Client

```typescript
// frontend/src/lib/apiClient.ts
import { env } from '@/lib/env';
import { getAccessToken, refreshAccessToken } from '@/lib/authClient';
import { logger } from '@/lib/logger';

class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
  const token = getAccessToken();
  const res = await fetch(`${env.NEXT_PUBLIC_API_URL}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    credentials: 'include',
    body: body ? JSON.stringify(body) : undefined,
  });
  
  if (res.status === 401 && !retried) {
    await refreshAccessToken();
    return request<T>(method, path, body, true);
  }
  
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new ApiError(res.status, json.error?.code ?? 'UNKNOWN', json.error?.message ?? 'Request failed', json.error?.details);
  }
  return json.data as T;
}

export const apiClient = {
  get: <T = unknown>(path: string) => request<T>('GET', path),
  post: <T = unknown>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T = unknown>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T = unknown>(path: string) => request<T>('DELETE', path),
};
```

## Env Config

```typescript
// frontend/src/lib/env.ts
import { z } from 'zod';

const schema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url(),
  NEXT_PUBLIC_WS_URL: z.string().url(),
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_FE_LOGS_ENABLED: z.enum(['true', 'false']).default('false'),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().min(1),
  NEXT_PUBLIC_DODO_PUBLIC_KEY: z.string().min(1).optional(),
});

export const env = schema.parse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_FE_LOGS_ENABLED: process.env.NEXT_PUBLIC_FE_LOGS_ENABLED,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  NEXT_PUBLIC_DODO_PUBLIC_KEY: process.env.NEXT_PUBLIC_DODO_PUBLIC_KEY,
});
```

Set in Amplify per environment (dev/staging/prod).

## FE Logger

```typescript
// frontend/src/lib/logger.ts
import { env } from './env';

const FE_LOGS_ON = env.NEXT_PUBLIC_FE_LOGS_ENABLED === 'true';
const IS_DEV = process.env.NODE_ENV !== 'production';

type LogMeta = Record<string, unknown> | undefined;

export const logger = {
  debug(msg: string, meta?: LogMeta) {
    if (IS_DEV && FE_LOGS_ON) console.log(`[debug] ${msg}`, meta ?? '');
  },
  info(msg: string, meta?: LogMeta) {
    if (IS_DEV && FE_LOGS_ON) console.info(`[info] ${msg}`, meta ?? '');
  },
  warn(msg: string, meta?: LogMeta) {
    if (IS_DEV && FE_LOGS_ON) console.warn(`[warn] ${msg}`, meta ?? '');
    // TODO when error tracking added: send to monitoring
  },
  error(msg: string, error?: unknown, meta?: LogMeta) {
    console.error(`[error] ${msg}`, error, meta ?? '');
    // TODO when error tracking added: capture exception
  },
};
```

Amplify env var `NEXT_PUBLIC_FE_LOGS_ENABLED`:
- `dev` → `true`
- `staging` → `true`
- `prod` → `false`

Errors are **always logged** regardless of toggle.

## PWA Setup

### next.config.js

```javascript
// frontend/next.config.js
import withPWAInit from 'next-pwa';

const withPWA = withPWAInit({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  skipWaiting: true,
  runtimeCaching: [
    {
      urlPattern: /^https:\/\/api\.[^/]+\/.*$/,
      handler: 'NetworkOnly',
      method: 'POST',
    },
    {
      urlPattern: /^https:\/\/api\.[^/]+\/.*$/,
      handler: 'NetworkOnly',
      method: 'PATCH',
    },
    {
      urlPattern: /^https:\/\/api\.[^/]+\/.*$/,
      handler: 'NetworkOnly',
      method: 'DELETE',
    },
    {
      urlPattern: /^https:\/\/api\.[^/]+\/.*$/,
      handler: 'StaleWhileRevalidate',
      method: 'GET',
      options: {
        cacheName: 'api-cache',
        expiration: { maxEntries: 100, maxAgeSeconds: 5 * 60 },
      },
    },
    {
      urlPattern: /\.(?:js|css|woff2|png|svg|ico|webp)$/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'static-assets',
        expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 3600 },
      },
    },
  ],
  fallbacks: {
    document: '/offline',
  },
});

export default withPWA({
  reactStrictMode: true,
  experimental: { typedRoutes: true },
});
```

### Manifest

```typescript
// frontend/src/app/manifest.ts
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Sales OS',
    short_name: 'SalesOS',
    description: 'AI-native sales OS for founder-led sellers',
    start_url: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0f172a',
    orientation: 'portrait-primary',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
```

### Install Prompt

```tsx
// frontend/src/components/InstallPrompt.tsx
'use client';
import { useEffect, useState } from 'react';
import Typography from '@/components/Typography';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);
  
  if (!deferredPrompt) return null;
  
  return (
    <aside className="fixed bottom-4 right-4 rounded-lg border bg-white p-4 shadow-lg">
      <Typography variant="h4">Install Sales OS</Typography>
      <Typography variant="bodySm">Add to your home screen for quick access.</Typography>
      <div className="mt-2 flex gap-2">
        <button onClick={async () => { await deferredPrompt.prompt(); setDeferredPrompt(null); }}>Install</button>
        <button onClick={() => setDeferredPrompt(null)}>Not now</button>
      </div>
    </aside>
  );
}
```

### Push Notifications

```typescript
// frontend/src/lib/pushNotifications.ts
import { env } from './env';
import { apiClient } from './apiClient';

export async function subscribeToPush(): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
  
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
  });
  
  await apiClient.post('/notifications/push/subscribe', subscription.toJSON());
  return true;
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(b64);
  return Uint8Array.from([...raw].map(c => c.charCodeAt(0)));
}
```

**Request permission contextually** — not on first load. Tie to a user action (e.g., "Enable notifications" toggle in Settings, or after the first deal is created).

### Offline Fallback Page

```tsx
// frontend/src/app/offline.tsx
import Typography from '@/components/Typography';

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <article className="text-center max-w-md">
        <Typography variant="h1" className="mb-2">You're offline</Typography>
        <Typography variant="bodyMd" className="mb-6">
          We couldn't reach the network. Some recently-viewed pages may still work.
        </Typography>
        <button onClick={() => window.location.reload()}>Try again</button>
      </article>
    </main>
  );
}
```

## State Management

Hierarchy (simplest that works):

1. **Local state** (`useState`) — UI-only (modal open, dropdown)
2. **URL state** (`useSearchParams`) — filters, sort, view
3. **SWR cache** — server data
4. **Context** (`SessionProvider`, `WorkspaceProvider`) — current user/workspace
5. **Zustand** — cross-component UI state (command palette open)

**Don't use Redux/MobX/Recoil/Jotai.** Overkill.

## Forms

`react-hook-form` + `zod`:

```tsx
'use client';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Typography from '@/components/Typography';

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

type FormData = z.infer<typeof schema>;

export default function LoginForm() {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });
  
  const onSubmit = async (data: FormData) => {
    await apiClient.post('/auth/login', data);
  };
  
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <fieldset>
        <Typography as="label" variant="label" htmlFor="email">Email</Typography>
        <input id="email" {...register('email')} type="email" autoComplete="email" />
        {errors.email && <Typography variant="caption" className="text-red-600" role="alert">{errors.email.message}</Typography>}
      </fieldset>
      <fieldset>
        <Typography as="label" variant="label" htmlFor="password">Password</Typography>
        <input id="password" {...register('password')} type="password" autoComplete="current-password" />
      </fieldset>
      <button type="submit" disabled={isSubmitting}>Sign in</button>
    </form>
  );
}
```

## States: Loading, Empty, Error

**Every data view must have all three.** Plus skeleton on load.

```tsx
if (error) return <ErrorState retry={() => mutate()} />;
if (!data) return <Skeleton />;
if (data.items.length === 0) return <EmptyState />;
return <List items={data.items} />;
```

Empty states should suggest next action:

```tsx
<EmptyState
  icon={<InboxIcon />}
  title="No deals yet"
  description="Connect Gmail or create a deal to get started."
  actions={[
    { label: 'Connect Gmail', href: '/settings/integrations' },
    { label: 'New deal', onClick: () => setOpen(true) },
  ]}
/>
```

## Mobile + PWA UX

Mobile-first. Every page usable at 320px wide.

- **Sidebar → bottom tab bar** on mobile (`hidden md:flex` / `flex md:hidden`)
- **Modals → bottom sheets** on mobile
- **Tables → card lists** on mobile
- **Tap targets ≥ 44px** (`min-h-11 min-w-11`)
- **Safe areas** — `env(safe-area-inset-*)` for iOS notch/home indicator
- **Standalone mode detection** — different chrome when launched as PWA

```typescript
const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
```

## Accessibility (Non-Negotiables)

- Keyboard accessible (Tab, Enter, Esc)
- Labels on every form input
- `aria-label` on icon-only buttons
- `role="alert"` on error messages
- Focus trap in modals (Radix `<Dialog>` handles this)
- Color contrast ≥ 4.5:1
- `prefers-reduced-motion` respected
- Semantic HTML (see `code-quality-standards`)

## Real-Time

See `realtime-features` skill. Use `useRealtime` hook:

```tsx
'use client';
import { useRealtime } from '@/hooks/useRealtime';

export default function PipelineView() {
  const { data, mutate } = useSWR('/deals', apiClient.get);
  
  useRealtime(`workspace:${session.workspaceId}`, (msg) => {
    if (msg.type === 'deal.stage_changed' || msg.type === 'deal.updated') {
      mutate();
    }
  });
  
  // ...
}
```

## URL State for Filters

```tsx
'use client';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';

export default function PipelineFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  
  const setFilter = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    router.push(`${pathname}?${next.toString()}`);
  };
  
  // ...
}
```

## Performance

- Code-split heavy components with `next/dynamic`
- `next/image` for all images
- Don't `useEffect` for derived state — compute in render
- Memoize selectively, not everywhere

## i18n — Translation Keys

**All user-facing strings use `next-intl`. No hardcoded text in any component.**
See `code-quality-standards` for the rule and key naming convention.

### Install

```bash
npm install next-intl
```

### Configuration

```typescript
// frontend/next.config.js — wrap with createNextIntlPlugin
import withPWAInit from 'next-pwa';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');
const withPWA = withPWAInit({ /* ... existing PWA config ... */ });

export default withNextIntl(withPWA({
  reactStrictMode: true,
  experimental: { typedRoutes: true },
}));
```

```typescript
// frontend/src/i18n/request.ts
import { getRequestConfig } from 'next-intl/server';

export default getRequestConfig(async () => {
  // v1: English only. Add locale detection here when adding more languages.
  return {
    locale: 'en',
    messages: (await import('../../messages/en.json')).default,
  };
});
```

### Usage in Server Components

```tsx
// frontend/src/app/(app)/pipeline/page.tsx
import { getTranslations } from 'next-intl/server';

export default async function PipelinePage() {
  const t = await getTranslations('pipeline');
  return (
    <main>
      <header>
        <Typography variant="h1">{t('title')}</Typography>
      </header>
      <PipelineView />
    </main>
  );
}
```

### Usage in Client Components

```tsx
// frontend/src/features/pipeline/PipelineView.tsx
'use client';
import { useTranslations } from 'next-intl';

export default function PipelineView() {
  const t = useTranslations('pipeline');
  const tCommon = useTranslations('common');

  if (deals.length === 0) {
    return (
      <EmptyState
        title={t('emptyState.title')}
        description={t('emptyState.description')}
        action={{ label: tCommon('actions.connectGmail'), href: '/settings/integrations' }}
      />
    );
  }
  // ...
}
```

### Type safety

Generate types so misspelled keys are caught at compile time:

```typescript
// frontend/src/types/next-intl.d.ts
import en from '../../messages/en.json';

type Messages = typeof en;

declare global {
  interface IntlMessages extends Messages {}
}
```

### Messages file location

```
frontend/
└── messages/
    └── en.json    # Single source of truth for all UI strings
```

Organise keys to match the feature/screen structure:

```json
{
  "auth": { "login": { ... }, "signup": { ... }, "forgotPassword": { ... } },
  "onboarding": { "steps": { ... }, "sync": { ... } },
  "pipeline": { "title": "Pipeline", "newDeal": "New deal", "emptyState": { ... } },
  "deals": { "detail": { ... }, "timeline": { ... } },
  "inbox": { ... },
  "contacts": { ... },
  "proposals": { ... },
  "settings": { "profile": { ... }, "workspace": { ... }, "billing": { ... } },
  "common": {
    "actions": { "save": "Save", "cancel": "Cancel", "delete": "Delete", "back": "Back" },
    "errors": { "generic": "Something went wrong. Please try again.", "network": "Connection error." },
    "states": { "loading": "Loading...", "saving": "Saving...", "saved": "Saved" }
  }
}
```

---

## Approved Libraries

| Use case | Library |
|----------|---------|
| Forms | `react-hook-form` + `@hookform/resolvers` + `zod` |
| Data fetching | `swr` |
| i18n / translation keys | `next-intl` |
| Accessible primitives | `@radix-ui/react-*` |
| Icons | `lucide-react` |
| Date | `date-fns` + `date-fns-tz` |
| Drag & drop | `@dnd-kit/core` |
| Markdown | `react-markdown` |
| Charts | `recharts` |
| Toast | `sonner` |
| Command palette | `cmdk` |
| PWA | `next-pwa` |
| Class merging | `clsx` + `tailwind-merge` (combined as `cn` util) |

**Ask before adding any other dependency.**

## Amplify Deployment

Amplify config (`frontend/amplify.yml`):
```yaml
version: 1
frontend:
  phases:
    preBuild:
      commands:
        - npm ci
    build:
      commands:
        - npm run build
  artifacts:
    baseDirectory: .next
    files:
      - '**/*'
  cache:
    paths:
      - node_modules/**/*
```

Env vars set in Amplify console per branch (dev/staging/prod).

## Common Drift Points

- **Raw `<div>` containing text** → use Typography
- **Hardcoded user-facing string** → use `t('key')` from next-intl (see i18n section)
- **Files >300 lines** → split (ESLint blocks)
- **PascalCase for `.ts`** → only for `.tsx` components
- **localStorage for auth tokens** → in-memory + httpOnly refresh cookie
- **Hardcoded API URL** → use `env.NEXT_PUBLIC_API_URL`
- **`<a>` with `onClick`** → use `<button>`
- **No empty state** → always handle empty case
- **Server Action mutations** → call backend via apiClient
- **`<a>` instead of `<Link>`** → use `Link` for internal navigation
- **`console.log` for debugging** → use `logger.debug`
