/* eslint-disable no-restricted-syntax */
'use client';

import { memo, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  type TooltipProps,
} from 'recharts';
import Card from '@/components/Card';
import { formatCompactCurrency, formatCurrency } from '@/lib/format';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface RevenueTrendPoint {
  date: string;
  won: number;
  pipeline: number;
  proposals: number;
}

interface RevenueChartProps {
  data: RevenueTrendPoint[];
}

/* ── Formatting helpers ── */

function formatDateShort(date: string): string {
  const d = new Date(date);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatDateFull(date: string): string {
  const d = new Date(date);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

/* ── Series configuration — purple palette ── */

const series = [
  { key: 'won', label: 'Won Revenue', color: '#a855f7' },
  { key: 'pipeline', label: 'New Pipeline', color: '#7e22ce' },
  { key: 'proposals', label: 'Proposals', color: '#c084fc' },
] as const;

/* ── Custom tooltip ── */

function CustomTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((sum, p) => sum + ((p.value as number) ?? 0), 0);
  return (
    <div className="rounded-xl border border-neutral-200 bg-white px-4 py-3 shadow-modal">
      <Typography variant="caption" className="text-[11px] font-medium text-neutral-400">
        {formatDateFull(label as string)}
      </Typography>
      <Typography variant="bodyMd" className="mt-0.5 text-lg font-bold tabular-nums text-neutral-900">
        {formatCurrency(total, '')}
      </Typography>
      <div className="mt-2 space-y-1">
        {payload
          .slice()
          .reverse()
          .map((entry) => (
            <div key={entry.dataKey} className="flex items-center gap-2 text-xs">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              <Typography variant="bodySm" className="text-neutral-500">{entry.name}</Typography>
              <Typography variant="bodySm" className="ml-auto tabular-nums font-medium text-neutral-700">
                {formatCurrency((entry.value as number) ?? 0, '')}
              </Typography>
            </div>
          ))}
      </div>
    </div>
  );
}

/* ── Period options ── */

type PeriodKey = '7d' | '30d' | '90d' | '12mo';

const periods = [
  { key: '7d' as PeriodKey, labelKey: '7d' },
  { key: '30d' as PeriodKey, labelKey: '30d' },
  { key: '90d' as PeriodKey, labelKey: '90d' },
  { key: '12mo' as PeriodKey, labelKey: '12mo' },
];

/* ── Aggregation helpers ── */

function aggregateToWeeks(points: RevenueTrendPoint[], numWeeks: number): RevenueTrendPoint[] {
  if (points.length === 0) return [];
  const chunkSize = Math.max(1, Math.floor(points.length / numWeeks));
  const weeks: RevenueTrendPoint[] = [];
  for (let i = 0; i < points.length; i += chunkSize) {
    const chunk = points.slice(i, i + chunkSize);
    const first = chunk[0]!;
    weeks.push({
      date: first.date,
      won: chunk.reduce((s, p) => s + p.won, 0),
      pipeline: chunk.reduce((s, p) => s + p.pipeline, 0),
      proposals: chunk.reduce((s, p) => s + p.proposals, 0),
    });
  }
  return weeks;
}

/* ── Striped pattern for secondary bars ── */

function StripedPattern() {
  return (
    <defs>
      <pattern id="striped" patternUnits="userSpaceOnUse" width="4" height="4" patternTransform="rotate(45)">
        <rect width="4" height="4" fill="#7e22ce" />
        <line x1="0" y1="0" x2="0" y2="4" stroke="#c084fc" strokeWidth="2" />
      </pattern>
    </defs>
  );
}

/* ── Main component ── */

const RevenueChart = memo(function RevenueChart({ data }: RevenueChartProps) {
  const t = useTranslations('dashboard.revenueChart');
  const [period, setPeriod] = useState<PeriodKey>('30d');

  const handlePeriod = useCallback((key: PeriodKey) => setPeriod(key), []);

  if (!data || data.length === 0) return null;

  let filtered: RevenueTrendPoint[];
  switch (period) {
    case '7d':
      filtered = data.slice(-7);
      break;
    case '90d':
      filtered = aggregateToWeeks(data, 13);
      break;
    case '12mo':
      filtered = aggregateToWeeks(data, 12);
      break;
    case '30d':
    default:
      filtered = data.slice(-30);
      break;
  }

  const totalRevenue = filtered.reduce((s, d) => s + d.won + d.pipeline + d.proposals, 0);
  const halfPoint = Math.floor(filtered.length / 2);
  const sumAll = (arr: RevenueTrendPoint[]) =>
    arr.reduce((s, d) => s + d.won + d.pipeline + d.proposals, 0);
  const firstHalf = sumAll(filtered.slice(0, halfPoint));
  const secondHalf = sumAll(filtered.slice(halfPoint));
  const changePercent =
    firstHalf > 0 ? Math.round(((secondHalf - firstHalf) / firstHalf) * 100) : 0;
  const isUp = changePercent >= 0;

  return (
    <Card padding="none" className="overflow-hidden">
      {/* Header */}
      <div className="flex flex-col gap-4 px-6 pt-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Typography variant="overline" className="text-neutral-400">
            Revenue Analytics
          </Typography>
          <Typography variant="displayMd" className="mt-1 text-3xl font-bold tracking-tight text-neutral-900 tabular-nums">
            {formatCompactCurrency(totalRevenue)}
          </Typography>
          <div className="mt-1 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                isUp ? 'text-success' : 'text-danger'
              }`}
            >
              {isUp ? (
                <TrendingUp className="h-3 w-3" />
              ) : (
                <TrendingDown className="h-3 w-3" />
              )}
              {isUp ? '+' : ''}
              {changePercent}%
            </span>
            <Typography variant="bodyXs" className="text-neutral-400">vs prior period</Typography>
          </div>

          {/* Legend */}
          <div className="mt-3 flex items-center gap-4">
            {series.map((s) => (
              <div key={s.key} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <Typography variant="caption" className="text-[11px] text-neutral-400">{s.label}</Typography>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-1 rounded-full bg-neutral-100 p-0.5">
          {periods.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => handlePeriod(p.key)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-200 ${
                period === p.key
                  ? 'bg-dark-card text-white shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-700'
              }`}
            >
              {t(`periods.${p.labelKey}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Rounded bar chart */}
      <div className="px-2 pb-2 pt-4 sm:px-4">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart
            data={filtered}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
            barCategoryGap="20%"
          >
            <StripedPattern />

            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#a1a1aa', fontSize: 10 }}
              tickFormatter={formatDateShort}
              interval={period === '7d' ? 0 : 'preserveStartEnd'}
              dy={8}
            />

            <YAxis hide domain={[0, 'auto']} />

            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(168,85,247,0.05)' }} />

            {/* Won Revenue bars */}
            <Bar
              dataKey="won"
              name="Won Revenue"
              fill="#a855f7"
              radius={[8, 8, 0, 0]}
              stackId="revenue"
              animationDuration={800}
            />

            {/* Pipeline bars — striped pattern */}
            <Bar
              dataKey="pipeline"
              name="New Pipeline"
              fill="url(#striped)"
              radius={[8, 8, 0, 0]}
              stackId="revenue"
              animationDuration={900}
            />

            {/* Proposal bars */}
            <Bar
              dataKey="proposals"
              name="Proposals"
              fill="#c084fc"
              radius={[8, 8, 0, 0]}
              stackId="revenue"
              animationDuration={1000}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
});

export default RevenueChart;
