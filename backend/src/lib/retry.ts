interface RetryOptions {
  maxAttempts?: number;
  backoffMs?: number;
  shouldRetry?: (err: unknown) => boolean;
}

/**
 * Retries an async operation with exponential backoff.
 * Default: 3 attempts, 200ms initial backoff, doubles each attempt.
 */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const { maxAttempts = 3, backoffMs = 200, shouldRetry = () => true } = opts;

  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!shouldRetry(err) || attempt === maxAttempts) throw err;
      await new Promise(r => setTimeout(r, backoffMs * 2 ** (attempt - 1)));
    }
  }
  throw lastErr;
}
