/* eslint-disable no-restricted-syntax */
'use client';

import { memo, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  type TooltipProps,
} from 'recharts';
import Card from '@/components/Card';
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

function formatCurrency(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(1)}M`;
  if (dollars >= 1_000) return `$${(dollars / 1_000).toFixed(1)}k`;
  return `$${dollars.toFixed(0)}`;
}

function formatFullCurrency(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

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

/* ── Series configuration ── */

const series = [
  { key: 'won', label: 'Won Revenue', color: '#047857' },
  { key: 'pipeline', label: 'New Pipeline', color: '#10b981' },
  { key: 'proposals', label: 'Proposals', color: '#6ee7b7' },
] as const;

/* ── Custom tooltip ── */

function CustomTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const total = payload.reduce((sum, p) => sum + ((p.value as number) ?? 0), 0);
  return (
    <div className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-lg">
      <Typography variant="caption" className="text-[11px] font-medium text-slate-400">
        {formatDateFull(label as string)}
      </Typography>
      <Typography variant="bodyMd" className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
        {formatFullCurrency(total)}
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
              <Typography variant="bodySm" className="text-slate-500">{entry.name}</Typography>
              <Typography variant="bodySm" className="ml-auto tabular-nums font-medium text-slate-700">
                {formatFullCurrency((entry.value as number) ?? 0)}
              </Typography>
            </div>
          ))}
      </div>
    </div>
  );
}

/* ── Period options ── */

const periods = [
  { key: '7d' as PeriodKey, labelKey: '7d' },
  { key: '30d' as PeriodKey, labelKey: '30d' },
  { key: '90d' as PeriodKey, labelKey: '90d' },
  { key: '12mo' as PeriodKey, labelKey: '12mo' },
];

/* ── Custom vertical cursor line ── */

function CustomCursor({ points, height }: { points?: { x: number; y: number }[]; height?: number }) {
  if (!points || points.length === 0) return null;
  const x = points[0]!.x;
  return (
    <line
      x1={x}
      y1={0}
      x2={x}
      y2={height ?? 200}
      stroke="#10b981"
      strokeWidth={1}
      strokeDasharray="4 4"
      strokeOpacity={0.4}
    />
  );
}

/* ── Period config ── */

type PeriodKey = '7d' | '30d' | '90d' | '12mo';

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

/* ── Main component ── */

const RevenueChart = memo(function RevenueChart({ data }: RevenueChartProps) {
  const t = useTranslations('dashboard.revenueChart');
  const [period, setPeriod] = useState<PeriodKey>('30d');

  const handlePeriod = useCallback((key: PeriodKey) => setPeriod(key), []);

  if (!data || data.length === 0) return null;

  // Filter/aggregate data based on period
  let filtered: RevenueTrendPoint[];
  switch (period) {
    case '7d':
      filtered = data.slice(-7);
      break;
    case '90d':
      // 30 data points aggregated into 13 weekly chunks (~1 week per chunk)
      filtered = aggregateToWeeks(data, 13);
      break;
    case '12mo':
      // 30 data points aggregated into 12 monthly chunks
      filtered = aggregateToWeeks(data, 12);
      break;
    case '30d':
    default:
      filtered = data.slice(-30);
      break;
  }

  // Summary stats — total across all series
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
      {/* Header: summary + legend + period pills */}
      <div className="mb-4 flex flex-col gap-4 px-6 pt-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Typography variant="overline" className="text-slate-400">
            Revenue
          </Typography>
          <Typography variant="displayMd" className="mt-1 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
            {formatCurrency(totalRevenue)}
          </Typography>
          <div className="mt-1 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                isUp ? 'text-emerald-600' : 'text-red-500'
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
            <Typography variant="bodyXs" className="text-slate-400">vs prior period</Typography>
          </div>

          {/* Legend */}
          <div className="mt-3 flex items-center gap-4">
            {series.map((s) => (
              <div key={s.key} className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <Typography variant="caption" className="text-[11px] text-slate-400">{s.label}</Typography>
              </div>
            ))}
          </div>
        </div>

        <div className="flex gap-1 rounded-lg bg-slate-100 p-0.5">
          {periods.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => handlePeriod(p.key)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-all duration-200 ${
                period === p.key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {t(`periods.${p.labelKey}`)}
            </button>
          ))}
        </div>
      </div>

      {/* Stacked spline area chart */}
      <div className="px-2 pb-2 pt-4 sm:px-4">
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart
            data={filtered}
            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
          >
            <defs>
              {/* Won — deep emerald */}
              <linearGradient id="gradWon" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#047857" stopOpacity={0.6} />
                <stop offset="100%" stopColor="#047857" stopOpacity={0.15} />
              </linearGradient>
              {/* Pipeline — medium emerald */}
              <linearGradient id="gradPipeline" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity={0.5} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0.1} />
              </linearGradient>
              {/* Proposals — light mint */}
              <linearGradient id="gradProposals" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6ee7b7" stopOpacity={0.45} />
                <stop offset="100%" stopColor="#6ee7b7" stopOpacity={0.08} />
              </linearGradient>
            </defs>

            {/* Minimal x-axis — date labels only, no axis line */}
            <XAxis
              dataKey="date"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#94a3b8', fontSize: 10 }}
              tickFormatter={formatDateShort}
              interval={period === '7d' ? 0 : 'preserveStartEnd'}
              dy={8}
            />

            {/* Hidden y-axis — proportioned but invisible */}
            <YAxis hide domain={[0, 'auto']} />

            {/* Custom tooltip with breakdown */}
            <Tooltip
              content={<CustomTooltip />}
              cursor={<CustomCursor />}
            />

            {/* Layer 1 (bottom): Won Revenue — deepest emerald */}
            <Area
              type="natural"
              dataKey="won"
              name="Won Revenue"
              stackId="revenue"
              stroke="#047857"
              strokeWidth={0}
              fill="url(#gradWon)"
              animationDuration={1000}
              animationEasing="ease-out"
              dot={false}
              activeDot={false}
            />

            {/* Layer 2 (middle): New Pipeline — medium emerald */}
            <Area
              type="natural"
              dataKey="pipeline"
              name="New Pipeline"
              stackId="revenue"
              stroke="#10b981"
              strokeWidth={0}
              fill="url(#gradPipeline)"
              animationDuration={1100}
              animationEasing="ease-out"
              dot={false}
              activeDot={false}
            />

            {/* Layer 3 (top): Proposals — light mint, with visible stroke */}
            <Area
              type="natural"
              dataKey="proposals"
              name="Proposals"
              stackId="revenue"
              stroke="#34d399"
              strokeWidth={2}
              fill="url(#gradProposals)"
              animationDuration={1200}
              animationEasing="ease-out"
              dot={false}
              activeDot={{
                r: 5,
                stroke: '#10b981',
                strokeWidth: 2.5,
                fill: '#ffffff',
                filter: 'drop-shadow(0 0 4px rgba(16, 185, 129, 0.4))',
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
});

export default RevenueChart;

