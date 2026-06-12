import { getApiKey, getApiUrl, setAuthExpired } from './storage';

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  retries = MAX_RETRIES,
): Promise<T> {
  const [apiUrl, apiKey] = await Promise.all([getApiUrl(), getApiKey()]);
  if (!apiKey) throw new ApiError(401, 'NO_KEY', 'API key not configured');

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${apiUrl}${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });

      // Handle auth expiry
      if (res.status === 401) {
        await setAuthExpired(true);
        throw new ApiError(401, 'AUTH_EXPIRED', 'Authentication expired');
      }

      if (res.status === 204) return undefined as T;

      const json = (await res.json()) as ApiResponse<T>;

      if (!res.ok || !json.success) {
        const err = new ApiError(
          res.status,
          json.error?.code ?? 'UNKNOWN',
          json.error?.message ?? 'Request failed',
        );

        // Only retry on 5xx errors
        if (res.status >= 500 && attempt < retries) {
          lastError = err;
          await sleep(BASE_DELAY_MS * Math.pow(2, attempt));
          continue;
        }

        throw err;
      }

      // Clear auth expired on successful request
      await setAuthExpired(false);

      return json.data as T;
    } catch (err) {
      if (err instanceof ApiError) {
        // Don't retry 4xx errors
        if (err.status < 500) throw err;
      }

      lastError = err instanceof Error ? err : new Error(String(err));

      // Retry network errors
      if (attempt < retries) {
        await sleep(BASE_DELAY_MS * Math.pow(2, attempt));
        continue;
      }
    }
  }

  throw lastError ?? new Error('Request failed after retries');
}

export function get<T>(path: string): Promise<T> {
  return request<T>('GET', path);
}

export function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('POST', path, body);
}

export function patch<T>(path: string, body?: unknown): Promise<T> {
  return request<T>('PATCH', path, body);
}

export function del<T>(path: string): Promise<T> {
  return request<T>('DELETE', path);
}
