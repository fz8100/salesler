import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { ExternalServiceError } from '@/lib/errors';
import type { CalendarCredentials } from './calendar.types';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3';
const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/userinfo.email';

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  token_type: string;
}

export interface GoogleCalendarListItem {
  id: string;
  summary: string;
  primary?: boolean;
  accessRole: string;
}

export interface GoogleEventAttendee {
  email?: string;
  displayName?: string;
  responseStatus?: string;
  self?: boolean;
}

export interface GoogleEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: GoogleEventAttendee[];
}

interface GoogleEventsResponse {
  items?: GoogleEvent[];
  nextSyncToken?: string;
  nextPageToken?: string;
}

function getClientId(): string {
  if (!env.GOOGLE_OAUTH_CLIENT_ID) {
    throw new ExternalServiceError('Google Calendar');
  }
  return env.GOOGLE_OAUTH_CLIENT_ID;
}

function getClientSecret(): string {
  if (!env.GOOGLE_OAUTH_CLIENT_SECRET) {
    throw new ExternalServiceError('Google Calendar');
  }
  return env.GOOGLE_OAUTH_CLIENT_SECRET;
}

function logGoogleError(context: string, status: number, body: string): void {
  try {
    const parsed = JSON.parse(body) as { error?: string; error_description?: string };
    logger.error(context, new Error(parsed.error ?? 'unknown'), {
      status,
      errorDescription: parsed.error_description,
    });
  } catch {
    logger.error(context, new Error('Non-JSON error response'), { status });
  }
}

export function buildAuthUrl(
  state: string,
  pkce?: { codeChallenge: string; codeChallengeMethod: string },
): string {
  const params = new URLSearchParams({
    client_id: getClientId(),
    redirect_uri: `${env.API_URL}/calendar/callback`,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  if (pkce) {
    params.set('code_challenge', pkce.codeChallenge);
    params.set('code_challenge_method', pkce.codeChallengeMethod);
  }
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCode(
  code: string,
  codeVerifier?: string,
): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    code,
    client_id: getClientId(),
    client_secret: getClientSecret(),
    redirect_uri: `${env.API_URL}/calendar/callback`,
    grant_type: 'authorization_code',
  });
  if (codeVerifier) {
    body.set('code_verifier', codeVerifier);
  }
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!res.ok) {
    logGoogleError('Google token exchange failed', res.status, await res.text());
    throw new ExternalServiceError('Google Calendar');
  }

  return res.json() as Promise<GoogleTokenResponse>;
}

export async function refreshAccessToken(refreshToken: string): Promise<{
  accessToken: string;
  expiresAt: number;
}> {
  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: refreshToken,
      client_id: getClientId(),
      client_secret: getClientSecret(),
      grant_type: 'refresh_token',
    }),
  });

  if (!res.ok) {
    logGoogleError('Google token refresh failed', res.status, await res.text());
    throw new ExternalServiceError('Google Calendar');
  }

  const data = (await res.json()) as GoogleTokenResponse;
  return {
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
}

export async function getUserEmail(accessToken: string): Promise<string> {
  const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new ExternalServiceError('Google Calendar');
  }

  const data = (await res.json()) as { email: string };
  return data.email;
}

export async function listCalendars(
  accessToken: string,
): Promise<GoogleCalendarListItem[]> {
  const res = await fetch(`${GOOGLE_CALENDAR_API}/users/me/calendarList`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    throw new ExternalServiceError('Google Calendar');
  }

  const data = (await res.json()) as { items?: GoogleCalendarListItem[] };
  return data.items ?? [];
}

export async function fetchEvents(
  accessToken: string,
  calendarId: string,
  opts: { syncToken?: string; timeMin?: string; timeMax?: string },
): Promise<{ events: GoogleEvent[]; nextSyncToken?: string }> {
  const allEvents: GoogleEvent[] = [];
  let pageToken: string | undefined;
  let nextSyncToken: string | undefined;

  do {
    const params = new URLSearchParams({
      singleEvents: 'true',
      maxResults: '250',
    });

    if (opts.syncToken) {
      params.set('syncToken', opts.syncToken);
    } else {
      if (opts.timeMin) params.set('timeMin', opts.timeMin);
      if (opts.timeMax) params.set('timeMax', opts.timeMax);
      params.set('orderBy', 'startTime');
    }

    if (pageToken) params.set('pageToken', pageToken);

    const url = `${GOOGLE_CALENDAR_API}/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    // 410 Gone: syncToken invalid, signal caller to do full sync
    if (res.status === 410) {
      return { events: [], nextSyncToken: undefined };
    }

    if (!res.ok) {
      logGoogleError('Google Calendar events fetch failed', res.status, await res.text());
      throw new ExternalServiceError('Google Calendar');
    }

    const data = (await res.json()) as GoogleEventsResponse;
    allEvents.push(...(data.items ?? []));
    pageToken = data.nextPageToken;
    nextSyncToken = data.nextSyncToken;
  } while (pageToken);

  return { events: allEvents, nextSyncToken };
}

export function ensureValidToken(credentials: CalendarCredentials): boolean {
  return credentials.expiresAt > Date.now() + 5 * 60 * 1000;
}
