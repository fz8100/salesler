import { cookies } from 'next/headers';

interface ServerSession {
  user: { name: string };
}

interface ValidatedServerSession {
  user: { name: string; isSuperAdmin: boolean };
}

/**
 * Server-side session guard for layouts.
 *
 * Only checks that the refresh_token cookie exists — it does NOT call the
 * backend or rotate the token. Rotating the token server-side (via fetch)
 * would issue a new Set-Cookie that Next.js cannot forward to the browser
 * from a server component, leaving the browser with a stale token and
 * logging the user out on the next client-side refresh.
 *
 * The actual session is bootstrapped client-side by SessionBootstrap, which
 * calls /auth/refresh in the browser so the rotated cookie is stored properly.
 */
export async function getServerSession(): Promise<ServerSession | null> {
  const cookieStore = await cookies();
  const hasSession = !!cookieStore.get('refresh_token')?.value;
  if (!hasSession) return null;
  // Return a placeholder — SessionBootstrap will populate the real user
  // (name, tier, etc.) once it runs refreshAccessToken() client-side.
  return { user: { name: '' } };
}

/**
 * Server-side session check for admin layouts.
 *
 * Only checks that the refresh_token cookie exists — does NOT call the
 * backend. Calling /auth/refresh server-side would rotate the token, but
 * Next.js cannot forward the new Set-Cookie to the browser from a server
 * component. The browser would then hold a stale (rotated-out) cookie,
 * triggering token-reuse detection and revoking all sessions.
 *
 * The actual isSuperAdmin guard is enforced client-side by AdminShell
 * (reads user from Redux state) and server-side by admin API endpoints.
 */
export async function getServerSessionWithValidation(): Promise<ValidatedServerSession | null> {
  const cookieStore = await cookies();
  const hasSession = !!cookieStore.get('refresh_token')?.value;
  if (!hasSession) return null;
  // Return a placeholder — the client-side AdminShell component will check
  // isSuperAdmin from Redux state after hydration.
  return { user: { name: '', isSuperAdmin: true } };
}
