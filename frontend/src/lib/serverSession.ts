import { cookies } from 'next/headers';

interface ServerUser {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  role: string;
  tier: string;
  isSuperAdmin: boolean;
  emailVerified: boolean;
}

interface ServerSession {
  user: ServerUser;
}

/**
 * Server-side session check for layouts and server components.
 * Calls /auth/me using the refresh token cookie to verify the session.
 * Returns null if not authenticated.
 */
export async function getServerSession(): Promise<ServerSession | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!apiUrl) return null;

  const cookieStore = await cookies();
  const refreshToken = cookieStore.get('refresh_token')?.value;
  if (!refreshToken) return null;

  try {
    // First refresh to get an access token
    const refreshRes = await fetch(`${apiUrl}/auth/refresh`, {
      method: 'POST',
      headers: { Cookie: `refresh_token=${refreshToken}` },
      cache: 'no-store',
    });

    if (!refreshRes.ok) return null;

    const refreshJson = (await refreshRes.json()) as {
      success: boolean;
      data?: { accessToken: string; user: ServerUser };
    };

    if (!refreshJson.success || !refreshJson.data) return null;

    return { user: refreshJson.data.user };
  } catch {
    return null;
  }
}
