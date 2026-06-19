/* eslint-disable no-restricted-syntax */

/**
 * Locked design tokens for non-Tailwind contexts (chart configs, SVG fills,
 * inline styles where unavoidable). Tailwind classes should be preferred
 * wherever possible — use these only when CSS utility classes aren't an option.
 */

export const COLORS = {
  accent: {
    50: '#ecfdf5',
    100: '#d1fae5',
    200: '#a7f3d0',
    300: '#6ee7b7',
    400: '#34d399',
    500: '#10b981',
    600: '#059669',
    700: '#047857',
    800: '#065f46',
    900: '#064e3b',
  },
  slate: {
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    500: '#64748b',
    700: '#334155',
    900: '#0f172a',
  },
  red: { 500: '#ef4444' },
  amber: { 500: '#f59e0b' },
  sky: { 500: '#0ea5e9' },
} as const;

export const RADIUS = {
  default: '0.5rem',
  card: '0.75rem',
  modal: '1rem',
  full: '9999px',
} as const;

export const SHADOWS = {
  ambient: '0 1px 2px 0 rgb(0 0 0 / 0.04)',
  raised: '0 4px 8px -2px rgb(0 0 0 / 0.08)',
  overlay: '0 20px 40px -8px rgb(0 0 0 / 0.16)',
} as const;
