/* eslint-disable no-restricted-syntax */

/**
 * Locked design tokens for non-Tailwind contexts (chart configs, SVG fills,
 * inline styles where unavoidable). Tailwind classes should be preferred
 * wherever possible — use these only when CSS utility classes aren't an option.
 */

export const COLORS = {
  primary: {
    50: '#faf5ff',
    100: '#f3e8ff',
    200: '#e9d5ff',
    300: '#d8b4fe',
    400: '#c084fc',
    500: '#a855f7',
    600: '#9333ea',
    700: '#7e22ce',
    800: '#6b21a8',
    900: '#581c87',
  },
  neutral: {
    50: '#fafafa',
    100: '#f4f4f5',
    200: '#e4e4e7',
    300: '#d4d4d8',
    400: '#a1a1aa',
    500: '#71717a',
    600: '#52525b',
    700: '#3f3f46',
    800: '#27272a',
    900: '#18181b',
    950: '#09090b',
  },
  success: {
    DEFAULT: '#16A34A',
    bg: '#DCFCE7',
  },
  danger: {
    DEFAULT: '#DC2626',
    bg: '#FEE2E2',
  },
  warning: '#EA580C',
  info: '#3B82F6',
  chart: {
    purple: '#A855F7',
    blue: '#3B82F6',
    orange: '#F97316',
    teal: '#14B8A6',
    amber: '#F59E0B',
  },
  gradient: {
    purple: '#C084FC',
    peach: '#FDBA74',
  },
  darkCard: '#18181B',
  darkCardText: '#FAFAFA',
  appBg: '#F3F4F6',
  card: '#FFFFFF',
} as const;

export const RADIUS = {
  card: '24px',
  button: '9999px',
  element: '12px',
  full: '9999px',
} as const;

export const SHADOWS = {
  card: '0 10px 40px -10px rgba(0,0,0,0.04)',
  cardHover: '0 20px 50px -12px rgba(0,0,0,0.08)',
  modal: '0 25px 60px -12px rgba(0,0,0,0.16)',
} as const;

export const TYPOGRAPHY = {
  kpi: {
    fontSize: '36px',
    lineHeight: '1.1',
    fontWeight: '700',
    letterSpacing: '-0.02em',
  },
  h1: {
    fontSize: '24px',
    lineHeight: '1.3',
    fontWeight: '600',
  },
  h2: {
    fontSize: '18px',
    lineHeight: '1.4',
    fontWeight: '600',
  },
  body: {
    fontSize: '14px',
    lineHeight: '1.5',
    fontWeight: '400',
  },
  sm: {
    fontSize: '12px',
    lineHeight: '1.4',
    fontWeight: '400',
  },
} as const;

/** Dark mode token overrides (referenced at runtime) */
export const DARK_TOKENS = {
  appBg: '#09090b',
  card: '#18181b',
  darkCard: '#27272a',
  darkCardText: '#fafafa',
  sidebar: '#18181b',
  sidebarActive: '#3f1d6e',
  sidebarText: '#a1a1aa',
  sidebarActiveText: '#c084fc',
} as const;

/** Alias for backwards compatibility — prefer COLORS.primary */
export const COLORS_ACCENT = COLORS.primary;
