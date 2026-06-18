import { env } from '@/lib/env';
import { ExternalServiceError } from '@/lib/errors';
import { logger } from '@/lib/logger';

const SLACK_API = 'https://slack.com/api';

const BOT_SCOPES = [
  'channels:read',
  'channels:history',
  'groups:read',
  'groups:history',
  'im:history',
  'mpim:history',
  'chat:write',
  'users:read',
  'users:read.email',
].join(',');

interface SlackOAuthResponse {
  ok: boolean;
  error?: string;
  access_token: string;
  token_type: string;
  scope: string;
  bot_user_id: string;
  app_id: string;
  team: { id: string; name: string };
  authed_user?: { id: string; access_token?: string; scope?: string };
}

interface SlackChannel {
  id: string;
  name: string;
  is_channel: boolean;
  is_group: boolean;
  is_im: boolean;
  is_mpim: boolean;
  is_shared: boolean;
  is_ext_shared: boolean;
}

interface SlackUser {
  id: string;
  name: string;
  real_name?: string;
  profile: {
    email?: string;
    display_name?: string;
    real_name?: string;
  };
  is_bot: boolean;
}

// S18.05: Retry with exponential backoff and rate-limit handling
const MAX_RETRIES = 3;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function slackFetch<T>(
  method: string,
  token: string,
  params?: Record<string, string>,
  body?: Record<string, unknown>,
): Promise<T> {
  const url = new URL(`${SLACK_API}/${method}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      url.searchParams.set(k, v);
    }
  }

  const options: RequestInit = {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json; charset=utf-8' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  };

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const res = await fetch(url.toString(), options);

    // Handle rate limiting (429)
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get('retry-after') ?? '1');
      const waitMs = retryAfter * 1000;
      logger.warn('Slack API rate limited', { method, retryAfter, attempt });
      if (attempt < MAX_RETRIES) {
        await delay(waitMs);
        continue;
      }
      throw new ExternalServiceError(`Slack API ${method}: rate limited after ${MAX_RETRIES} retries`);
    }

    // Retry on transient errors (5xx)
    if (res.status >= 500 && attempt < MAX_RETRIES) {
      const backoff = Math.pow(2, attempt) * 500;
      logger.warn('Slack API server error, retrying', { method, status: res.status, attempt, backoff });
      await delay(backoff);
      continue;
    }

    if (!res.ok) {
      throw new ExternalServiceError(`Slack API ${method} HTTP ${res.status}`);
    }

    const json = (await res.json()) as { ok: boolean; error?: string } & T;
    if (!json.ok) {
      logger.warn('Slack API error', { method, error: json.error });
      throw new ExternalServiceError(`Slack API ${method}: ${json.error}`);
    }

    return json;
  }

  // Should never reach here, but TypeScript needs it
  throw new ExternalServiceError(`Slack API ${method}: max retries exceeded`);
}

export function buildOAuthUrl(state: string): string {
  if (!env.SLACK_CLIENT_ID) throw new ExternalServiceError('SLACK_CLIENT_ID is not configured');
  const params = new URLSearchParams({
    client_id: env.SLACK_CLIENT_ID,
    scope: BOT_SCOPES,
    redirect_uri: `${env.API_URL}/slack/callback`,
    state,
  });
  return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
}

export async function exchangeOAuthCode(code: string): Promise<SlackOAuthResponse> {
  if (!env.SLACK_CLIENT_ID || !env.SLACK_CLIENT_SECRET) {
    throw new ExternalServiceError('Slack OAuth credentials are not configured');
  }
  const params = new URLSearchParams({
    client_id: env.SLACK_CLIENT_ID,
    client_secret: env.SLACK_CLIENT_SECRET,
    code,
    redirect_uri: `${env.API_URL}/slack/callback`,
  });

  const res = await fetch(`${SLACK_API}/oauth.v2.access`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!res.ok) {
    throw new ExternalServiceError(`Slack OAuth exchange HTTP ${res.status}`);
  }

  const json = (await res.json()) as SlackOAuthResponse;
  if (!json.ok) {
    logger.warn('Slack OAuth exchange failed', { error: json.error });
    throw new ExternalServiceError(`Slack OAuth: ${json.error}`);
  }

  return json;
}

export async function listConversations(
  token: string,
): Promise<SlackChannel[]> {
  const channels: SlackChannel[] = [];
  let cursor: string | undefined;

  do {
    const params: Record<string, string> = {
      types: 'public_channel,private_channel,im,mpim',
      exclude_archived: 'true',
      limit: '200',
    };
    if (cursor) params.cursor = cursor;

    const result = await slackFetch<{
      channels: SlackChannel[];
      response_metadata?: { next_cursor?: string };
    }>('conversations.list', token, params);

    channels.push(...result.channels);
    cursor = result.response_metadata?.next_cursor || undefined;
  } while (cursor);

  return channels;
}

export async function postMessage(
  token: string,
  channelId: string,
  text: string,
  opts?: { thread_ts?: string; blocks?: unknown[] },
): Promise<{ ts: string; channel: string }> {
  const body: Record<string, unknown> = { channel: channelId, text };
  if (opts?.thread_ts) body.thread_ts = opts.thread_ts;
  if (opts?.blocks) body.blocks = opts.blocks;

  return slackFetch<{ ts: string; channel: string }>(
    'chat.postMessage',
    token,
    undefined,
    body,
  );
}

export async function getUserInfo(
  token: string,
  userId: string,
): Promise<SlackUser> {
  const result = await slackFetch<{ user: SlackUser }>(
    'users.info',
    token,
    { user: userId },
  );
  return result.user;
}

export async function getUserByEmail(
  token: string,
  email: string,
): Promise<SlackUser | null> {
  try {
    const result = await slackFetch<{ user: SlackUser }>(
      'users.lookupByEmail',
      token,
      { email },
    );
    return result.user;
  } catch {
    return null;
  }
}

export function mapChannelType(
  ch: SlackChannel,
): 'im' | 'channel' | 'mpim' | 'group' {
  if (ch.is_im) return 'im';
  if (ch.is_mpim) return 'mpim';
  if (ch.is_group) return 'group';
  return 'channel';
}

export function isSlackConnect(ch: SlackChannel): boolean {
  return ch.is_shared || ch.is_ext_shared;
}
