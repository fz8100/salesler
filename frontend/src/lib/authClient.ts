import { TOKEN_STORAGE_KEY, TOKEN_EXPIRES_KEY, USER_STORAGE_KEY } from '@/lib/constants';

export interface User {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  role: 'owner' | 'member';
  tier: 'free' | 'solo' | 'pro' | 'team';
  isSuperAdmin: boolean;
  emailVerified: boolean;
  onboardingStep: number;
}

/**
 * Reads the access token from localStorage. Returns null when missing or
 * within 30 seconds of expiry so callers trigger a refresh instead.
 */
export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!token) return null;
  const expiresAt = Number(localStorage.getItem(TOKEN_EXPIRES_KEY) ?? '0');
  if (Date.now() >= expiresAt - 30_000) return null;
  return token;
}

// Singleton promise — deduplicates concurrent refresh calls so that
// simultaneous 401 retries don't each rotate the token independently,
// which would cause every request after the first to fail with a
// replayed-token error and log the user out.
let refreshInFlight: Promise<string | null> | null = null;

export function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = doRefresh().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 2000]; // delays between attempts

async function doRefresh(): Promise<string | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      const res = await fetch(`${apiUrl}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });

      if (res.ok) {
        const json = (await res.json()) as {
          data: { accessToken: string; expiresIn: number; user?: User };
        };
        const data = json.data;
        const expiresAt = Date.now() + data.expiresIn * 1000;
        localStorage.setItem(TOKEN_STORAGE_KEY, data.accessToken);
        localStorage.setItem(TOKEN_EXPIRES_KEY, String(expiresAt));
        if (data.user) {
          localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
        }
        return data.accessToken;
      }

      // 401/403 means the session is genuinely invalid — no point retrying
      if (res.status === 401 || res.status === 403) {
        return null;
      }

      // 5xx or other errors — retry if we have attempts left
    } catch {
      // Network error — retry if we have attempts left
    }

    // Wait before retrying (unless this was the last attempt)
    if (attempt < MAX_RETRIES - 1) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS[attempt]));
    }
  }

  return null;
}
