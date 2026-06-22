/* eslint-disable no-restricted-syntax */
import { COLORS } from '@/lib/designTokens';

export const BLOCK_COLORS = {
  chart: [COLORS.primary[500], COLORS.primary[400], COLORS.primary[300], COLORS.primary[200], COLORS.primary[500], COLORS.primary[400]],
  callout: {
    info: { bg: '#eff6ff', border: COLORS.chart.blue, text: '#1e40af' },
    success: { bg: '#f0fdf4', border: '#22c55e', text: '#166534' },
    warning: { bg: '#fffbeb', border: COLORS.chart.amber, text: '#92400e' },
    highlight: { bg: '#faf5ff', border: COLORS.chart.purple, text: '#6b21a8' },
  },
  metricCard: {
    bg: '#ffffff',
    border: '#e2e8f0',
    up: COLORS.success.DEFAULT,
    down: COLORS.danger.DEFAULT,
    neutral: '#64748b',
  },
  timeline: {
    dot: COLORS.chart.purple,
    line: '#e2e8f0',
    date: '#64748b',
  },
  table: {
    headerBg: '#f8fafc',
    border: '#e2e8f0',
    stripeRow: '#f8fafc',
  },
};
