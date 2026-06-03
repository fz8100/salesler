import type { BaseQueryFn } from '@reduxjs/toolkit/query';
import type { RootState } from '@/store';
import { updateAccessToken, updateUser, logoutWithRedirect } from '@/store/slices/authSlice';
import type { User } from '@/lib/authClient';

export interface ApiError {
  status: number;
  code: string;
  message: string;
  details?: unknown;
}

interface RequestArgs {
  url: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
}

function buildUrl(path: string, params?: Record<string, string | number | boolean | undefined | null>): string {
  if (!params) return path;
  const searchParams = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      searchParams.set(k, String(v));
    }
  }
  const qs = searchParams.toString();
  return qs ? `${path}?${qs}` : path;
}

// Inner layer: raw fetch using token from Redux state
const rawBaseQuery: BaseQueryFn<RequestArgs, unknown, ApiError> = async (
  { url, method = 'GET', body, params },
  api,
) => {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;
  const state = api.getState() as RootState;
  const token = state.auth.accessToken;

  const fullUrl = buildUrl(`${apiUrl}${url}`, params);

  let res: Response;
  try {
    res = await fetch(fullUrl, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    return {
      error: { status: 0, code: 'NETWORK_ERROR', message: 'Network request failed' },
    };
  }

  let json: { success: boolean; data?: unknown; error?: { code: string; message: string; details?: unknown } };
  try {
    json = (await res.json()) as typeof json;
  } catch {
    return {
      error: { status: res.status, code: 'PARSE_ERROR', message: 'Failed to parse response' },
    };
  }

  if (!res.ok || !json.success) {
    return {
      error: {
        status: res.status,
        code: json.error?.code ?? 'UNKNOWN',
        message: json.error?.message ?? 'Request failed',
        details: json.error?.details,
      },
    };
  }

  return { data: json.data };
};

// Outer layer: handles 401 → refresh → retry
export const saleslerBaseQuery: BaseQueryFn<RequestArgs, unknown, ApiError> = async (
  args,
  api,
  extraOptions,
) => {
  let result = await rawBaseQuery(args, api, extraOptions);

  if (result.error && result.error.status === 401) {
    // Attempt refresh — browser sends HTTP-only cookie automatically
    const refreshResult = await rawBaseQuery(
      { url: '/auth/refresh', method: 'POST' },
      api,
      extraOptions,
    );

    if (refreshResult.data) {
      const data = refreshResult.data as { accessToken: string; expiresIn: number; user?: User };
      api.dispatch(updateAccessToken({ accessToken: data.accessToken, expiresIn: data.expiresIn }));
      if (data.user) {
        api.dispatch(updateUser(data.user));
      }
      // Retry original request
      result = await rawBaseQuery(args, api, extraOptions);
    } else {
      // Refresh failed — log out
      api.dispatch(logoutWithRedirect());
    }
  }

  return result;
};
