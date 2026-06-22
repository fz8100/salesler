/* eslint-disable no-restricted-syntax */
import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { AreaChart, Area, ResponsiveContainer } from 'recharts';
import Typography from '@/components/Typography';
import { COLORS } from '@/lib/designTokens';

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
  secondaryMetrics?: SecondaryMetric[];
  sparklineData?: number[];
  variant?: 'default' | 'dark' | 'gradient';
  loading?: boolean;
  className?: string;
}

/* ── Trend badge ── */

const TrendBadge = memo(function TrendBadge({
  trend,
}: {
  trend: NonNullable<StatCardProps['trend']>;
}) {
  const dir = trend.direction ?? (trend.value >= 0 ? 'up' : 'down');
  if (dir === 'neutral') return null;
  const isUp = dir === 'up';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium',
        isUp ? 'bg-green-50 text-success' : 'bg-red-50 text-danger',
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
    </span>
  );
});

/* ── Mini sparkline ── */

const MiniSparkline = memo(function MiniSparkline({
  data,
  isDark,
}: {
  data: number[];
  isDark?: boolean;
}) {
  const strokeColor = isDark ? COLORS.primary[400] : COLORS.primary[500];
  const chartData = data.map((value, index) => ({ value, index }));

  return (
    <div style={{ width: 90, height: 36 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="spark-default" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.3} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={strokeColor}
            strokeWidth={1.5}
            fill="url(#spark-default)"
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
        <div className="h-4 w-20 rounded bg-neutral-200" />
        <div className="h-4 w-12 rounded bg-neutral-200" />
      </div>
      <div className="mb-3 flex items-end justify-between">
        <div>
          <div className="mb-1 h-8 w-24 rounded bg-neutral-200" />
          <div className="h-3 w-16 rounded bg-neutral-100" />
        </div>
        <div className="h-9 w-[90px] rounded bg-neutral-100" />
      </div>
      <div className="flex gap-4 border-t border-neutral-100 pt-3">
        <div className="h-4 w-16 rounded bg-neutral-100" />
        <div className="h-4 w-16 rounded bg-neutral-100" />
        <div className="h-4 w-16 rounded bg-neutral-100" />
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
  secondaryMetrics,
  sparklineData,
  variant = 'default',
  loading,
  className,
}: StatCardProps) {
  if (loading) {
    return (
      <div className={cn('rounded-[24px] bg-white p-6 shadow-card', className)}>
        <LoadingSkeleton />
      </div>
    );
  }

  const isDark = variant === 'dark';
  const isGradient = variant === 'gradient';

  return (
    <div
      className={cn(
        'rounded-[24px] p-6 transition-all duration-300 hover:shadow-card-hover min-w-0',
        variant === 'default' && 'bg-white shadow-card',
        variant === 'dark' && 'bg-dark-card text-dark-card-text',
        variant === 'gradient' && 'bg-gradient-to-br from-gradient-purple to-gradient-peach text-white',
        className,
      )}
    >
      {/* Header: icon + title + trend badge */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {icon && (
            <div
              className={cn(
                'rounded-xl p-1.5',
                isDark && 'bg-white/10 text-white',
                isGradient && 'bg-white/20 text-white',
                !isDark && !isGradient && 'bg-primary-50 text-primary-600',
              )}
            >
              {icon}
            </div>
          )}
          <Typography variant="h5" className={cn(isDark || isGradient ? 'text-white/80' : 'text-neutral-700')}>
            {title}
          </Typography>
        </div>
        {trend && <TrendBadge trend={trend} />}
      </div>

      <div className="mb-3 flex items-end justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1">
          <Typography
            variant="displayKpi"
            className={cn(
              'tabular-nums truncate',
              isDark && 'text-white',
              isGradient && 'text-white',
              !isDark && !isGradient && 'text-neutral-900',
            )}
          >
            {value}
          </Typography>
          {primaryLabel && (
            <Typography
              variant="bodyXs"
              className={cn(
                'truncate',
                isDark || isGradient ? 'text-white/60' : 'text-neutral-500',
              )}
            >
              {primaryLabel}
            </Typography>
          )}
        </div>
        {sparklineData && sparklineData.length >= 2 && (
          <MiniSparkline data={sparklineData} isDark={isDark} />
        )}
      </div>

      {/* Footer: secondary metrics */}
      {secondaryMetrics && secondaryMetrics.length > 0 && (
        <div
          className={cn(
            'flex flex-wrap items-center gap-2 border-t pt-3',
            isDark || isGradient ? 'border-white/10' : 'border-neutral-100',
          )}
        >
          {secondaryMetrics.map((metric, index) => (
            <span key={metric.label} className="flex items-center gap-2">
              <span
                className={cn(
                  'text-xs',
                  isDark || isGradient
                    ? 'text-white/70'
                    : metric.highlight
                      ? 'text-primary-600 font-medium'
                      : 'text-neutral-500',
                )}
              >
                <span className={cn('font-semibold', (isDark || isGradient) && 'text-white')}>
                  {metric.value}
                </span>{' '}
                {metric.label}
              </span>
              {index < secondaryMetrics.length - 1 && (
                <span className={cn(isDark || isGradient ? 'text-white/20' : 'text-neutral-300')}>|</span>
              )}
            </span>
          ))}
        </div>
      )}
    </div>
  );
});

export default StatCard;
