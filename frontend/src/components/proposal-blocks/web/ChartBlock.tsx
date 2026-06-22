/* eslint-disable no-restricted-syntax */
'use client';
import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import type { ChartData } from '../types';
import Typography from '@/components/Typography';
import { BLOCK_COLORS } from '../blockStyles';

interface ChartBlockProps {
  type: 'bar' | 'donut' | 'funnel';
  chartData?: ChartData;
  accentColor?: string;
}

const tooltipStyle = {
  backgroundColor: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: '0.5rem',
  boxShadow: '0 4px 8px -2px rgb(0 0 0 / 0.08)',
  padding: '8px 12px',
  fontSize: '0.75rem',
};

const defaultColors = BLOCK_COLORS.chart;

export default function ChartBlock({ type, chartData, accentColor }: ChartBlockProps) {
  const primaryColor = accentColor ?? '#a855f7';

  const isEmpty = !chartData || !chartData.labels || chartData.labels.length === 0;

  const barData = useMemo(() => {
    if (!chartData || !chartData.labels) return [];
    return chartData.labels.map((label, i) => {
      const row: Record<string, string | number> = { name: label };
      chartData.datasets.forEach((ds) => {
        row[ds.name] = ds.values[i] ?? 0;
      });
      return row;
    });
  }, [chartData]);

  const pieData = useMemo(() => {
    if (!chartData || !chartData.labels || !chartData.datasets[0]) return [];
    return chartData.labels.map((label, i) => ({
      name: label,
      value: chartData.datasets[0].values[i] ?? 0,
      color: chartData.datasets[0].color ?? defaultColors[i % defaultColors.length],
    }));
  }, [chartData]);

  const funnelData = useMemo(() => {
    if (!chartData || !chartData.labels || !chartData.datasets[0]) return [];
    return chartData.labels.map((label, i) => ({
      name: label,
      value: chartData.datasets[0].values[i] ?? 0,
    }));
  }, [chartData]);

  if (isEmpty) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-dashed border-neutral-200 bg-neutral-50 py-12">
        <Typography variant="bodySm" className="text-neutral-400">
          No data
        </Typography>
      </div>
    );
  }

  return (
    <div className="w-full">
      {chartData.title && (
        <Typography variant="h5" className="mb-4 text-neutral-800">
          {chartData.title}
        </Typography>
      )}

      <div className="w-full">
        {type === 'bar' && (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={barData} margin={{ top: 8, right: 8, left: -16, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
              <YAxis tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '0.75rem', color: '#64748b' }} />
              {chartData.datasets.map((ds, i) => (
                <Bar
                  key={ds.name}
                  dataKey={ds.name}
                  fill={ds.color ?? (i === 0 ? primaryColor : defaultColors[i % defaultColors.length])}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}

        {type === 'donut' && (
          <ResponsiveContainer width="100%" height={260}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={90}
                dataKey="value"
                animationDuration={800}
                stroke="none"
                paddingAngle={2}
              >
                {pieData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: '0.75rem', color: '#64748b' }} />
            </PieChart>
          </ResponsiveContainer>
        )}

        {type === 'funnel' && (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart
              data={funnelData}
              layout="vertical"
              margin={{ top: 4, right: 8, left: 8, bottom: 4 }}
              barCategoryGap={8}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
              <YAxis
                dataKey="name"
                type="category"
                tick={{ fontSize: 12, fill: '#64748b' }}
                axisLine={false}
                tickLine={false}
                width={100}
              />
              <Tooltip contentStyle={tooltipStyle} />
              <Bar
                dataKey="value"
                fill={primaryColor}
                radius={[0, 4, 4, 0]}
                maxBarSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {chartData.note && (
        <Typography variant="caption" className="mt-2 block text-center">
          {chartData.note}
        </Typography>
      )}
    </div>
  );
}
