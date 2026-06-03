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
 * Validated server-side session that calls the backend /auth/me endpoint
 * to verify the user's identity and roles. Used for admin layout protection
 * where cookie-only checks are insufficient.
 */
export async function getServerSessionWithValidation(): Promise<ValidatedServerSession | null> {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get('refresh_token')?.value;
  if (!refreshToken) return null;

  try {
    const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '';
    const res = await fetch(`${apiUrl}/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `refresh_token=${refreshToken}`,
      },
      cache: 'no-store',
    });

    if (!res.ok) return null;

    const data = await res.json();
    if (!data?.success || !data?.data?.user) return null;

    return {
      user: {
        name: data.data.user.name ?? '',
        isSuperAdmin: data.data.user.isSuperAdmin === true,
      },
    };
  } catch {
    return null;
  }
}
