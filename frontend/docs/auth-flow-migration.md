# Salesler — Opsler Auth Flow Migration

## Status Legend
- [ ] Pending
- [x] Done
- [~] In Progress

---

## Step 1: `src/lib/constants.ts` — Storage key constants
- [x] Create file with TOKEN_STORAGE_KEY, TOKEN_EXPIRES_KEY, USER_STORAGE_KEY

## Step 2: `src/lib/authClient.ts` — Slim to token-only helpers
- [x] Remove currentUser, getUser(), setSession(), clearSession()
- [x] Keep User interface
- [x] Update getAccessToken() to read from localStorage
- [x] Keep refreshAccessToken() / doRefresh() — update to write to localStorage

## Step 3: `src/store/slices/authSlice.ts` — Redux auth slice
- [x] Create AuthState interface
- [x] hydrateAuth() action
- [x] setCredentials() action
- [x] updateAccessToken() action
- [x] updateUser() action
- [x] logout() action
- [x] logoutWithRedirect() action
- [x] clearLogoutRedirect() action

## Step 4: `src/store/index.ts` — Add auth reducer
- [x] Import authReducer from slices/authSlice
- [x] Add auth: authReducer to reducer map

## Step 5: `src/store/api/authApi.ts` — Add mutations
- [x] login mutation
- [x] signup mutation
- [x] logout mutation
- [x] forgotPassword mutation
- [x] resetPassword mutation

## Step 6: `src/store/baseQuery.ts` — Redux token + reauth pattern
- [x] Remove authClient imports
- [x] Inner rawBaseQuery reads token from Redux state
- [x] Outer saleslerBaseQuery handles 401 + refresh + retry
- [x] On refresh failure: dispatch logoutWithRedirect()

## Step 7: `src/hooks/useAuth.ts` — Auth hook
- [x] login() with role-based routing
- [x] register()
- [x] logout()
- [x] Return user, isAuthenticated, isLoggingIn, isRegistering

## Step 8: `src/components/AppInitializer.tsx` + delete SessionBootstrap.tsx
- [x] Create AppInitializer with hydrateAuth on mount
- [x] Watch pendingLogoutRedirect for soft logout
- [x] Delete SessionBootstrap.tsx

## Step 9: `src/providers/ReduxProvider.tsx` — Wrap with AppInitializer
- [x] Import AppInitializer
- [x] Wrap children inside Provider with AppInitializer

## Step 10: `src/app/(app)/layout.tsx` — Remove SessionBootstrap
- [x] Remove SessionBootstrap import and JSX
- [x] Remove user prop from AppShell

## Step 11: `src/app/(admin)/layout.tsx` — Remove SessionBootstrap
- [x] Remove SessionBootstrap import and JSX

## Step 12: `src/app/(app)/AppShell.tsx` — Redux user + logout button
- [x] Remove AppShellProps interface + user prop
- [x] Remove getUser() import and useEffect calls
- [x] Add useAppSelector for user
- [x] Add logout button in sidebar footer

## Step 13: `src/app/(admin)/AdminShell.tsx` — isHydrated guard
- [x] Replace setTimeout + getUser() with Redux isHydrated guard
- [x] Remove authClient import

## Step 14: `src/app/(auth)/login/page.tsx` — Redirect-if-authenticated guard
- [x] Add Redux auth selectors
- [x] Add useEffect redirect based on isHydrated + isAuthenticated + user

## Step 15: `src/app/(auth)/login/LoginForm.tsx` — useAuth hook
- [x] Replace apiClient.post + setSession with useAuth().login()
- [x] Remove apiClient, setSession, User imports

## Step 16: `src/app/(auth)/signup/SignupForm.tsx` — useAuth hook
- [x] Replace apiClient.post with useAuth().register()
- [x] Remove apiClient import

## Step 17: `src/app/(auth)/forgot-password/page.tsx` — RTK mutation
- [x] Replace apiClient.post with useForgotPasswordMutation
- [x] Remove apiClient import

## Step 18: `src/app/(auth)/reset-password/ResetPasswordForm.tsx` — RTK mutation
- [x] Replace apiClient.post with useResetPasswordMutation
- [x] Remove apiClient import

## Step 19: `src/components/WorkspaceSwitcher.tsx` — Redux dispatch
- [x] Replace getUser() / setSession() with Redux dispatch(setCredentials(...))
- [x] Remove authClient imports

## Step 20: `src/app/layout.tsx` — Verify no changes needed
- [x] Verified — no changes required

---

## Verification Checklist
- [x] `npm run build` — zero type errors (verified: `tsc --noEmit` clean + `next build` succeeds)
- [ ] Fresh login → localStorage has all 3 keys
- [ ] Page reload → user name appears immediately (no flash)
- [ ] Expired token → silent refresh fires
- [ ] Logout → localStorage cleared → redirect to /login
- [ ] Admin guard → non-superadmin redirected instantly (no 1200ms wait)
- [ ] Already logged in → navigating to /login redirects to /dashboard
- [ ] Session expiry → 401 → refresh → retry → user stays logged in
- [ ] Refresh failure → logoutWithRedirect → soft router.replace('/login')
- [ ] Workspace switch → Redux + localStorage updated

---

## Additional Files Fixed (getUser migration)

19 additional files were updated to replace `getUser()` from `@/lib/authClient` with `useAppSelector((s) => s.auth.user)`:

- `src/app/(app)/dashboard/DashboardClient.tsx`
- `src/app/(app)/deals/[id]/DraftFollowupModal.tsx`
- `src/app/(app)/deals/[id]/page.tsx`
- `src/app/(app)/deals/[id]/VoiceMemoList.tsx`
- `src/app/(app)/inbox/page.tsx`
- `src/app/(app)/notifications/page.tsx`
- `src/app/(app)/pipeline/page.tsx`
- `src/app/(app)/proposals/[id]/page.tsx`
- `src/app/(app)/proposals/new/page.tsx`
- `src/app/(app)/proposals/page.tsx`
- `src/app/(app)/settings/audit-log/page.tsx`
- `src/app/(app)/settings/brand-voice/page.tsx`
- `src/app/(app)/settings/integrations/SlackIntegration.tsx`
- `src/app/(app)/settings/team/InviteModal.tsx`
- `src/app/(app)/settings/team/page.tsx`
- `src/app/(app)/settings/workspace/page.tsx`
- `src/app/invite/[token]/InviteAcceptContent.tsx`
- `src/app/onboarding/page.tsx`
- `src/components/NotificationBell.tsx`
