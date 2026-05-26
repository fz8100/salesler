const MAX_TS = 9999999999;

/**
 * Produces a reverse timestamp string suitable for DDB SK-based newest-first sort.
 * Usage: SK = `ACTIVITY#${reverseTs()}` — natural ascending sort yields newest first.
 */
export function reverseTs(now: number = Date.now()): string {
  return String(MAX_TS - Math.floor(now / 1000)).padStart(10, '0');
}
