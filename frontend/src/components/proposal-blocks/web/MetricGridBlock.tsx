/* eslint-disable no-restricted-syntax */
'use client';
import type { MetricItem } from '../types';
import Typography from '@/components/Typography';
import { BLOCK_COLORS } from '../blockStyles';
import { cn } from '@/lib/cn';

interface MetricGridBlockProps {
  metrics?: MetricItem[];
  accentColor?: string;
}

function TrendIndicator({ trend, trendValue }: { trend?: 'up' | 'down' | 'neutral'; trendValue?: string }) {
  if (!trend) return null;

  const colorMap = {
    up: { text: 'text-green-600', bg: 'bg-green-50', arrow: 'M5 10l7-7m0 0l7 7m-7-7v18' },
    down: { text: 'text-red-600', bg: 'bg-red-50', arrow: 'M19 14l-7 7m0 0l-7-7m7 7V3' },
    neutral: { text: 'text-slate-500', bg: 'bg-slate-50', arrow: '' },
  };

  const colors = colorMap[trend];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium',
        colors.bg,
        colors.text,
      )}
    >
      {trend !== 'neutral' && (
        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d={colors.arrow}
          />
        </svg>
      )}
      {trendValue}
    </span>
  );
}

export default function MetricGridBlock({ metrics, accentColor }: MetricGridBlockProps) {
  const isEmpty = !metrics || metrics.length === 0;

  if (isEmpty) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 py-10">
        <Typography variant="bodySm" className="text-slate-400">
          No data
        </Typography>
      </div>
    );
  }

  const gridCols = metrics.length <= 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

  return (
    <div className={cn('grid gap-4', gridCols)}>
      {metrics.map((metric, i) => {
        const hasTrend = metric.trend && metric.trendValue;

        return (
          <div
            key={i}
            className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md hover:border-slate-300"
          >
            <Typography variant="bodyXs" className="text-slate-500 mb-1">
              {metric.label}
            </Typography>

            <div className="flex items-end justify-between gap-2">
              <Typography variant="bodyLg" className="text-2xl font-bold tabular-nums text-slate-900 truncate">
                {metric.value}
              </Typography>
              {hasTrend && <TrendIndicator trend={metric.trend} trendValue={metric.trendValue} />}
            </div>
          </div>
        );
      })}
    </div>
  );
}
