/* eslint-disable no-restricted-syntax */
import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import Typography from '@/components/Typography';

/* ── Types ── */

export interface SecondaryMetric {
  value: string | number;
  label: string;
  href?: string;
  highlight?: boolean;
}

interface StatCardProps {
  title: string;
  value: string | number;
  primaryLabel?: string;
  icon?: ReactNode;
  trend?: { value: number; direction?: 'up' | 'down' | 'neutral'; label?: string };
  trendLabel?: string;
  secondaryMetrics?: SecondaryMetric[];
  sparklineData?: number[];
  colorScheme?: 'emerald' | 'blue' | 'purple' | 'amber' | 'rose';
  href?: string;
  loading?: boolean;
  className?: string;
}

/* ── Color config (matches Opsler DashboardMetricCard) ── */

const colorConfig = {
  emerald: {
    iconBg: 'bg-emerald-100',
    iconText: 'text-emerald-600',
    primaryText: 'text-emerald-900',
    highlight: 'text-emerald-600',
    sparkStroke: '#10b981',
    sparkFill: '#10b981',
  },
  blue: {
    iconBg: 'bg-blue-100',
    iconText: 'text-blue-600',
    primaryText: 'text-blue-900',
    highlight: 'text-blue-600',
    sparkStroke: '#3b82f6',
    sparkFill: '#3b82f6',
  },
  purple: {
    iconBg: 'bg-purple-100',
    iconText: 'text-purple-600',
    primaryText: 'text-purple-900',
    highlight: 'text-purple-600',
    sparkStroke: '#8b5cf6',
    sparkFill: '#8b5cf6',
  },
  amber: {
    iconBg: 'bg-amber-100',
    iconText: 'text-amber-600',
    primaryText: 'text-amber-900',
    highlight: 'text-amber-600',
    sparkStroke: '#f59e0b',
    sparkFill: '#f59e0b',
  },
  rose: {
    iconBg: 'bg-rose-100',
    iconText: 'text-rose-600',
    primaryText: 'text-rose-900',
    highlight: 'text-rose-600',
    sparkStroke: '#f43f5e',
    sparkFill: '#f43f5e',
  },
};

/* ── Trend badge ── */

const TrendBadge = memo(function TrendBadge({
  trend,
  trendLabel,
}: {
  trend: NonNullable<StatCardProps['trend']>;
  trendLabel?: string;
}) {
  const dir = trend.direction ?? (trend.value >= 0 ? 'up' : 'down');
  if (dir === 'neutral') return null;
  const isUp = dir === 'up';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium',
        isUp ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
      )}
    >
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d={isUp ? 'M5 10l7-7m0 0l7 7m-7-7v18' : 'M19 14l-7 7m0 0l-7-7m7 7V3'}
        />
      </svg>
      {Math.abs(trend.value)}%
      {trendLabel && (
        <span className="ml-1 text-slate-400 font-normal">{trendLabel}</span>
      )}
    </span>
  );
});

/* ── Mini sparkline (inline area chart) ── */

const MiniSparkline = memo(function MiniSparkline({
  data,
  color,
}: {
  data: number[];
  color: keyof typeof colorConfig;
}) {
  const { sparkStroke, sparkFill } = colorConfig[color];
  const chartData = data.map((value, index) => ({ value, index }));
  const gradId = `spark-${color}`;

  return (
    <div style={{ width: 120, height: 36 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={sparkFill} stopOpacity={0.3} />
              <stop offset="100%" stopColor={sparkFill} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={sparkStroke}
            strokeWidth={1.5}
            fill={`url(#${gradId})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
});

/* ── Loading skeleton ── */

const LoadingSkeleton = memo(function LoadingSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="mb-3 flex items-center justify-between">
        <div className="h-4 w-20 rounded bg-slate-200" />
        <div className="h-4 w-12 rounded bg-slate-200" />
      </div>
      <div className="mb-3 flex items-end justify-between">
        <div>
          <div className="mb-1 h-8 w-24 rounded bg-slate-200" />
          <div className="h-3 w-16 rounded bg-slate-100" />
        </div>
        <div className="h-9 w-[120px] rounded bg-slate-100" />
      </div>
      <div className="flex gap-4 border-t border-slate-100 pt-3">
        <div className="h-4 w-16 rounded bg-slate-100" />
        <div className="h-4 w-16 rounded bg-slate-100" />
        <div className="h-4 w-16 rounded bg-slate-100" />
      </div>
    </div>
  );
});

/* ── Main StatCard ── */

const StatCard = memo(function StatCard({
  title,
  value,
  primaryLabel,
  icon,
  trend,
  trendLabel,
  secondaryMetrics,
  sparklineData,
  colorScheme = 'emerald',
  loading,
  className,
}: StatCardProps) {
  const colors = colorConfig[colorScheme];

  if (loading) {
    return (
      <div className={cn('rounded-xl border border-slate-200 bg-white p-4 shadow-sm', className)}>
        <LoadingSkeleton />
      </div>
    );
  }

  return (
    <div
      className={cn(
        'rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition-all duration-300 hover:shadow-md hover:border-slate-300 hover:-translate-y-0.5 min-w-0',
        className,
      )}
    >
      {/* ── Header: icon + title + trend badge ── */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {icon && (
            <div className={cn('rounded-lg p-1.5', colors.iconBg, colors.iconText)}>
              {icon}
            </div>
          )}
          <Typography variant="h5" className="text-slate-900">{title}</Typography>
        </div>
        {trend && <TrendBadge trend={trend} trendLabel={trendLabel} />}
      </div>

      <div className="mb-3 flex items-end justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <Typography variant="bodyLg" className={cn('text-2xl font-bold tabular-nums truncate', colors.primaryText)}>
            {value}
          </Typography>
          {primaryLabel && (
            <Typography variant="bodyXs" className="text-slate-500 truncate">{primaryLabel}</Typography>
          )}
        </div>
        {sparklineData && sparklineData.length >= 2 && (
          <MiniSparkline data={sparklineData} color={colorScheme} />
        )}
      </div>

      {/* ── Footer: secondary metrics (pipe-separated) ── */}
      {secondaryMetrics && secondaryMetrics.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          {secondaryMetrics.map((metric, index) => (
            <span key={metric.label} className="flex items-center gap-2">
              <span
                className={cn(
                  'text-xs',
                  metric.highlight
                    ? cn(colors.highlight, 'font-medium')
                    : 'text-slate-500',
                )}
              >
                <span className="font-semibold text-slate-900">{metric.value}</span>{' '}
                {metric.label}
              </span>
              {index < secondaryMetrics.length - 1 && (
                <span className="text-slate-300">·</span>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

export default StatCard;

