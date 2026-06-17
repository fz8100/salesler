/**
 * Build a normalized search field from optional name parts.
 */
export function buildSearchField(parts: (string | undefined)[]): string {
  return parts.filter(Boolean).join(' ').toLowerCase();
}
