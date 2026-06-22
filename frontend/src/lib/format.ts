/* eslint-disable no-restricted-syntax */
/**
 * Shared formatting utilities. Single source of truth for currency, dates, etc.
 * Prefer these over inline helpers to avoid duplication across the codebase.
 */

/**
 * Format cents as compact currency (e.g. $1.2M, $45k, $500).
 * Used by dashboard stat cards, pipeline funnel, revenue charts, recent wins.
 */
export function formatCompactCurrency(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(1)}M`;
  if (dollars >= 1_000) return `$${(dollars / 1_000).toFixed(1)}k`;
  return `$${dollars.toFixed(0)}`;
}

/**
 * Format cents as full currency via Intl.NumberFormat (e.g. $1,234).
 * @param emptyPlaceholder Return value when cents is 0. Default "-".
 */
export function formatCurrency(cents: number, emptyPlaceholder = '-'): string {
  if (cents === 0) return emptyPlaceholder;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

/**
 * Format a past date string as a relative time label.
 * @param dateStr ISO date string
 * @param precision "minutes" | "days"
 */
export function formatRelativeDate(
  dateStr: string,
  precision: 'minutes' | 'days' = 'minutes',
): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffDay = Math.floor(diffMs / 86400000);

  if (precision === 'days') {
    if (diffDay === 0) return 'today';
    if (diffDay === 1) return 'yesterday';
    return `${diffDay}d ago`;
  }

  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);

  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

/** Shared fallback color for pipeline stages without an assigned color. */
export const FALLBACK_STAGE_COLOR = '#94a3b8';
