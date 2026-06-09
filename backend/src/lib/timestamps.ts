const MAX_TS = 9999999999;

/**
 * Produces a reverse timestamp string suitable for DDB SK-based newest-first sort.
 * Usage: SK = `ACTIVITY#${reverseTs()}` — natural ascending sort yields newest first.
 */
export function reverseTs(now: number = Date.now()): string {
  return String(MAX_TS - Math.floor(now / 1000)).padStart(10, '0');
}

/**
 * Get today's date (YYYY-MM-DD) in the given IANA timezone.
 * Falls back to UTC if timezone is invalid.
 */
export function getTodayInTimezone(timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')!.value;
    const m = parts.find((p) => p.type === 'month')!.value;
    const d = parts.find((p) => p.type === 'day')!.value;
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().split('T')[0]!;
  }
}

/**
 * Get the current hour (0-23) in the given IANA timezone.
 * Falls back to UTC hour if timezone is invalid.
 */
export function getHourInTimezone(timezone: string): number {
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const hourPart = parts.find((p) => p.type === 'hour');
    const hour = parseInt(hourPart?.value ?? '0', 10);
    // JS Intl can return 24 for midnight — normalize to 0
    return hour === 24 ? 0 : hour;
  } catch {
    return new Date().getUTCHours();
  }
}
