export interface User {
  id: string;
  email: string;
  name: string;
  workspaceId: string;
  role: 'owner' | 'member';
  tier: 'free' | 'solo' | 'pro' | 'team';
  isSuperAdmin: boolean;
  onboardingStep: number;
}

let accessToken: string | null = null;
let expiresAt = 0;
let currentUser: User | null = null;

export function setSession(token: string, expiresInSec: number, u: User): void {
  accessToken = token;
  expiresAt = Date.now() + expiresInSec * 1000;
  currentUser = u;
}

export function getAccessToken(): string | null {
  if (!accessToken) return null;
  if (Date.now() >= expiresAt - 30_000) return null; // 30s buffer before expiry
  return accessToken;
}

export function getUser(): User | null {
  return currentUser;
}

export function clearSession(): void {
  accessToken = null;
  expiresAt = 0;
  currentUser = null;
}

export async function refreshAccessToken(): Promise<string | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const res = await fetch(`${apiUrl}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  });
  if (!res.ok) {
    clearSession();
    window.location.href = '/login';
    return null;
  }
  const json = (await res.json()) as {
    data: { accessToken: string; expiresIn: number; user?: User };
  };
  const data = json.data;
  setSession(data.accessToken, data.expiresIn, data.user ?? currentUser!);
  return data.accessToken;
}
