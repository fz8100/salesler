# Feature 28: PWA & Mobile Responsive

## Overview

Progressive Web App (PWA) implementation with full mobile responsiveness. Users can install the app to home screen on iOS, Android, and desktop. Mobile experience is fully functional (not a stripped-down version) with touch-optimized UI, offline-tolerant reads, and push notifications (where supported). No native iOS/Android app in v1.

## Goals

- **Primary:** Founders can manage pipeline from phone with no compromise
- **Secondary:** Installable to home screen with native-feeling UX
- **Tertiary:** Graceful offline behavior for reads (cached pipeline view)

## Why PWA, Not Native Apps

- **Cost:** Native iOS + Android = 2 codebases, 2 stores, 2 review cycles
- **Speed:** Web changes ship in minutes; app store reviews take 1-7 days
- **Scope:** Indie founder targeting other founders; web-first is acceptable
- **Notification gap:** iOS PWA push notifications limited (iOS 16.4+ only); acceptable trade-off
- **v3 path:** If MRR justifies, build native iOS app (Android stays PWA)

## User Stories

**As a mobile user:**
- I want to install the app to my home screen and launch with one tap
- I want to check my pipeline from my phone during a commute
- I want to reply to a prospect email from my phone
- I want push notifications when a prospect emails or signs a proposal
- I want to record a voice memo on my phone after a meeting

**As a system:**
- Serve app shell from cache for instant load
- Cache last-fetched data so offline users see something useful
- Re-sync changes when network restored

## Detailed Behavior

### PWA Manifest

`manifest.json`:
```json
{
  "name": "[Product Name]",
  "short_name": "Product",
  "description": "Sales OS for founder-led sellers",
  "start_url": "/?source=pwa",
  "display": "standalone",
  "orientation": "portrait",
  "theme_color": "#000000",
  "background_color": "#ffffff",
  "icons": [
    { "src": "/icons/icon-72.png", "sizes": "72x72", "type": "image/png" },
    { "src": "/icons/icon-96.png", "sizes": "96x96", "type": "image/png" },
    { "src": "/icons/icon-128.png", "sizes": "128x128", "type": "image/png" },
    { "src": "/icons/icon-144.png", "sizes": "144x144", "type": "image/png" },
    { "src": "/icons/icon-152.png", "sizes": "152x152", "type": "image/png" },
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-384.png", "sizes": "384x384", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ],
  "shortcuts": [
    { "name": "Pipeline", "url": "/pipeline" },
    { "name": "Inbox", "url": "/inbox" },
    { "name": "New Proposal", "url": "/proposals/new" }
  ],
  "categories": ["productivity", "business"]
}
```

### Service Worker

**Strategy:** Workbox via Next.js PWA plugin (`next-pwa`).

**Caching strategies:**
- **App shell** (HTML, CSS, JS): Cache First, update in background
- **API GETs** (pipeline, deals, contacts): Stale-While-Revalidate (max age 5 min)
- **API mutations** (POST/PUT/PATCH/DELETE): Network only (no offline writes in v1)
- **Images:** Cache First, max 50 entries, max 30 days
- **AI requests:** Network only (no caching)

**Service worker registration:**
- On first visit: register SW, prompt to install (after 2 sessions)
- Auto-update: skip-waiting on new version, prompt user to refresh

### Install Prompt

**Browser prompts (via `beforeinstallprompt`):**
- Chrome/Edge: native prompt appears, capture event
- Safari iOS: manual instructions ("Add to Home Screen")
- Firefox: no install support, hide prompt

**In-app prompt:**
- After 2 sessions or 7 days active use, show banner: "Install [Product] for quick access"
- Defer: store dismissal date, don't re-prompt for 30 days
- Track install via `appinstalled` event for analytics

### Responsive Breakpoints

Tailwind defaults:
- `sm`: 640px (mobile landscape, large phones)
- `md`: 768px (tablets)
- `lg`: 1024px (small desktop)
- `xl`: 1280px (desktop)
- `2xl`: 1536px (large desktop)

**Mobile-first approach:**
- Base styles: mobile (320px+)
- Override at `md` and up for desktop

### Mobile Layout Adaptations

| Screen | Desktop | Mobile |
|--------|---------|--------|
| **Sidebar nav** | Left sidebar (240px wide) | Bottom tab bar (5 icons) |
| **Pipeline** | Kanban columns horizontal | Vertical stack OR swipeable kanban |
| **Deal detail** | Two-pane (timeline + sidebar) | Tabbed (Timeline / Details) |
| **Inbox** | Two-pane (list + reader) | List → detail navigation |
| **Proposal editor** | Two-pane (sections + canvas) | Sequential sections, vertical scroll |
| **Modals** | Centered dialog | Bottom sheet (slides up) |
| **Tables** | Multi-column | Card list (essential fields only) |
| **AI sidebar** | Right sidebar | Bottom drawer, expandable |

### Bottom Tab Bar (Mobile)

**5 primary tabs:**
1. 🏠 Home (Dashboard / daily brief)
2. 📊 Pipeline
3. 💬 Inbox (with unread badge)
4. 📄 Proposals
5. ⋯ More (Contacts, Settings, etc.)

**Floating action button (FAB):**
- "+" button bottom-right
- Tap → action sheet: New Deal / New Contact / New Proposal / Voice Memo
- Voice memo is primary CTA (highlighted)

### Touch Optimizations

- **Tap targets:** Minimum 44x44px (Apple HIG)
- **Swipe gestures:**
  - Pipeline cards: swipe right = advance stage, swipe left = bin/move back
  - Inbox: swipe right = mark done, swipe left = archive
  - Notification center: swipe to dismiss
- **Pull-to-refresh:** On list pages (pipeline, inbox, contacts)
- **Long press:** Context menu (e.g., long-press deal card → quick actions)
- **Haptic feedback:** On key actions (stage move, send email, sign proposal) — iOS only via Vibration API

### Mobile-Specific Features

**Voice memo:**
- Large red "Record" button on Dashboard for instant capture
- Background recording allowed (with persistent notification)
- Auto-upload when network available

**Camera:**
- "Scan business card" feature (v1.5): OCR contact info from photo
- Not in v1

**Share API:**
- "Share proposal" → native share sheet (iOS/Android)
- "Share to [Product]" from other apps (v1.5+)

### Offline Behavior

**v1 = read-only offline:**
- Cached pipeline view available
- Cached deal details available
- Banner: "You're offline. Showing last synced data."
- Actions disabled (buttons grayed): Edit, Send, Create, etc.
- Voice memo: recording still works, queued for upload

**v1.5+ offline writes:**
- IndexedDB queue for mutations
- Sync on reconnect with conflict resolution
- Use offline-aware API wrapper (single wrapper across app)

### Push Notifications (where supported)

**Web Push API:**
- Chrome (desktop + Android): full support
- Safari iOS 16.4+: limited support, requires home screen install
- Firefox: supported

**Permission flow:**
- Don't auto-prompt on first visit (annoying)
- Trigger after meaningful action (e.g., set up calendar, send first proposal)
- Modal: "Get notified when prospects reply or sign proposals. Allow notifications?"

**Backend:**
- Store push subscription endpoint per user (DynamoDB)
- Send via Web Push protocol (VAPID keys)
- Notifications mirror in-app notifications (subset: high-priority only)

### App Updates

**Workbox skipWaiting + clientsClaim:**
- New SW version available → notify user
- Banner: "New version available. [Refresh]"
- On refresh: load new SW, take control

**Force-update for critical fixes:**
- Server sends `app-version` header
- Client compares with local version
- Mismatch + critical flag: hard-reload (skip cache)

## Acceptance Criteria

### PWA Install
- [ ] manifest.json valid (passes Lighthouse PWA audit)
- [ ] Icons in all required sizes (72-512px)
- [ ] Install prompt appears after 2 sessions
- [ ] iOS: "Add to Home Screen" works (manual instructions provided)
- [ ] Android: native install prompt works
- [ ] Desktop: install prompt in Chrome/Edge
- [ ] After install: launches in standalone mode (no browser chrome)

### Service Worker
- [ ] SW registered on first visit
- [ ] App shell cached (HTML, CSS, JS)
- [ ] Cached app loads <1 second on repeat visit
- [ ] API GETs stale-while-revalidate (cached + background fetch)
- [ ] Mutations not cached (network-only)
- [ ] SW updates: prompt user to refresh, not automatic

### Mobile Responsive
- [ ] All pages render correctly on 320px width (smallest)
- [ ] All pages render correctly on 768px width (tablet)
- [ ] Bottom tab bar on mobile (instead of sidebar)
- [ ] Modals become bottom sheets on mobile
- [ ] Tables become card lists on mobile
- [ ] Tap targets ≥44x44px
- [ ] Forms usable with mobile keyboard (autocomplete, inputmode)

### Touch Interactions
- [ ] Pipeline cards: swipe to advance stage works
- [ ] Inbox emails: swipe to archive/mark done works
- [ ] Pull-to-refresh on list pages
- [ ] Long-press for context menus
- [ ] FAB: "+" action sheet works

### Offline Mode
- [ ] Cached pipeline visible offline
- [ ] Cached deal details visible offline
- [ ] "Offline" banner appears when disconnected
- [ ] Mutation buttons disabled offline
- [ ] Auto-recover when network restored
- [ ] Voice memo recording works offline (queues for upload)

### Push Notifications
- [ ] Permission prompt only after meaningful action
- [ ] Push subscription endpoint saved on grant
- [ ] Notifications appear when app closed (where browser supports)
- [ ] Tapping notification opens relevant entity in app
- [ ] Unsubscribe option in Settings

### Performance
- [ ] First Contentful Paint (FCP) <1.5s on 3G
- [ ] Time to Interactive (TTI) <3s on 3G
- [ ] Lighthouse PWA score: 100
- [ ] Lighthouse Performance: 90+

## Technical Implementation

### Next.js PWA Configuration

```javascript
// next.config.js
const withPWA = require('next-pwa')({
  dest: 'public',
  disable: process.env.NODE_ENV === 'development',
  register: true,
  skipWaiting: true,
  runtimeCaching: [
    {
      urlPattern: /^https:\/\/api\.product\.com\/.*\.(GET)$/,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'api-cache',
        expiration: { maxAgeSeconds: 300 } // 5 min
      }
    },
    {
      urlPattern: /\.(png|jpg|jpeg|svg|webp|ico)$/,
      handler: 'CacheFirst',
      options: {
        cacheName: 'image-cache',
        expiration: { maxEntries: 50, maxAgeSeconds: 30 * 24 * 60 * 60 }
      }
    }
  ]
});

module.exports = withPWA({
  // other Next config
});
```

### Push Notification Subscription (Client)

```typescript
async function subscribeToPush() {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
  });
  
  await fetch('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify(subscription),
    headers: { 'Content-Type': 'application/json' }
  });
}
```

### Push Send (Backend)

```typescript
import webpush from 'web-push';

webpush.setVapidDetails(
  'mailto:support@product.com',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

async function sendPush(userId: string, payload: PushPayload) {
  const subscriptions = await getPushSubscriptions(userId);
  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(sub, JSON.stringify(payload));
    } catch (err) {
      if (err.statusCode === 410) {
        // Subscription expired, remove
        await deletePushSubscription(sub.endpoint);
      }
    }
  }
}
```

## Data Model (DynamoDB Single-Table)

**Push Subscription:**
- PK: `USER#<userId>`
- SK: `PUSH_SUB#<subscriptionId>`
- Attributes: `endpoint`, `keys` (p256dh, auth), `userAgent`, `createdAt`, `lastUsedAt`

**App Version (for force-update):**
- PK: `CONFIG`
- SK: `APP_VERSION`
- Attributes: `version`, `minCompatibleVersion`, `forceUpdate` (bool), `releaseNotes`

## Edge Cases

**1. iOS Safari install:** Requires manual user action.
- Show modal with screenshot instructions when user on iOS Safari
- Detect with `'standalone' in navigator` to check if already installed

**2. SW update during active session:**
- New version detected → toast: "Update available"
- User can dismiss or click "Refresh"
- Don't force-reload (loses unsaved state)

**3. Storage quota exceeded:**
- Cache API has quota (typically 6-10% of disk)
- On QuotaExceeded: clear old image cache, retry
- Eviction policy: LRU

**4. Push subscription expired (410 Gone):**
- Backend removes subscription from DB
- Client re-subscribes on next visit if permission granted

**5. iOS PWA limitations:**
- No background sync
- No IndexedDB sometimes (private mode)
- Detect and graceful degrade

**6. Slow network (2G/3G):**
- App shell from cache loads instantly
- Show skeleton screens for API data
- Aggressive timeouts (10s) with retry

**7. Update conflicts (multi-tab):**
- Multiple tabs receive update signal
- First to refresh activates new SW
- Other tabs receive `controllerchange` event, prompt refresh

## Testing Steps

### Install on Desktop (Chrome)
1. Open app in Chrome
2. ✅ After 2 visits: install icon in address bar
3. Click install → app opens in standalone window
4. ✅ Launches from app drawer

### Install on Android (Chrome)
1. Open app in Chrome on Android
2. ✅ After meaningful interaction: "Add to Home Screen" prompt
3. Add → icon appears on home screen
4. Launch → no browser chrome (standalone)

### Install on iOS (Safari)
1. Open app in Safari on iOS
2. Tap Share → "Add to Home Screen"
3. ✅ Icon appears on home screen
4. Launch → standalone mode

### Mobile Pipeline
1. Open pipeline on phone
2. ✅ Bottom tab bar visible
3. ✅ Pipeline columns scroll horizontally OR stack vertically
4. Swipe deal card right
5. ✅ Card moves to next stage (with haptic feedback)
6. Pull down to refresh
7. ✅ Pipeline refetches

### Offline Mode
1. Load pipeline online
2. Enable airplane mode
3. Reload app
4. ✅ Pipeline visible (cached)
5. ✅ Banner: "You're offline"
6. ✅ Edit/send buttons grayed
7. Disable airplane mode
8. ✅ Banner clears, fresh data fetches

### Push Notification
1. On phone, install app
2. Trigger permission prompt (set up calendar)
3. Allow notifications
4. From another browser, send email to prospect (matching deal)
5. ✅ Push notification appears on phone
6. Tap notification → opens deal detail in app

### Performance Audit
1. Run Lighthouse on production build
2. ✅ PWA score: 100
3. ✅ Performance: 90+
4. ✅ Accessibility: 95+
5. ✅ Best Practices: 100

## Performance Targets

- **FCP (3G):** <1.5 seconds
- **TTI (3G):** <3 seconds
- **App shell load (cached):** <500ms
- **Lighthouse PWA:** 100
- **Lighthouse Performance:** ≥90
- **Bundle size:** <500KB gzipped (initial)

## Out of Scope (v2+)

- Native iOS app — v3+ (if MRR justifies)
- Native Android app — v3+ (PWA likely sufficient)
- Background sync for offline writes — v1.5
- Camera-based business card scanner — v1.5
- App shortcuts on long-press icon (deep linking) — v1.5
- Share target API (share to app from other apps) — v1.5
- Periodic background sync — v2
- Web NFC for contact exchange — v3+
- AR features — never

## Notes

- **iOS PWA testing:** Use real device (simulator doesn't fully replicate)
- **Lighthouse CI:** integrate into deploy pipeline; fail if PWA score <90
- **Service worker debugging:** Chrome DevTools → Application → Service Workers
- **VAPID keys:** generate once, store in AWS Secrets Manager
- **Web Push library:** `web-push` npm package, well-maintained
- **Icon design:** purposes "any maskable" for adaptive icons on Android
- **Offline cache busting:** version SW filename (sw-v2.js) on major changes
- **Reuse Opsler:** PWA setup (manifest, SW config, install prompts), responsive component patterns
