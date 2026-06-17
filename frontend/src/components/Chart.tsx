/* eslint-disable no-restricted-syntax */
'use client';

import { memo, type ReactNode } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { COLORS } from '@/lib/designTokens';

interface ChartContainerProps {
  height?: number;
  children: ReactNode;
  className?: string;
}

export function ChartContainer({ height = 220, children, className }: ChartContainerProps) {
  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height={height}>
        {children as React.ReactElement}
      </ResponsiveContainer>
    </div>
  );
}

// Shared tooltip style
const tooltipStyle = {
  backgroundColor: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: '0.5rem',
  boxShadow: '0 4px 8px -2px rgb(0 0 0 / 0.08)',
  padding: '8px 12px',
  fontSize: '0.75rem',
};

const gridProps = {
  strokeDasharray: '3 3',
  stroke: COLORS.slate[100],
  vertical: false,
};

const axisProps = {
  tick: { fill: COLORS.slate[500], fontSize: 11 },
  tickLine: false,
  axisLine: false,
};

// ─── Area Chart ───

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ChartData = Record<string, any>[];

interface AreaChartWidgetProps {
  data: ChartData;
  dataKey: string;
  xKey: string;
  color?: string;
  gradientId?: string;
  height?: number;
  formatTooltip?: (value: number) => string;
  formatXAxis?: (value: string) => string;
}

export const AreaChartWidget = memo(function AreaChartWidget({
  data,
  dataKey,
  xKey,
  color = COLORS.accent[500],
  gradientId = 'chartAreaGrad',
  height = 220,
  formatTooltip,
  formatXAxis,
}: AreaChartWidgetProps) {
  return (
    <ChartContainer height={height}>
      <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.2} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid {...gridProps} />
        <XAxis
          dataKey={xKey}
          {...axisProps}
          tickFormatter={formatXAxis}
        />
        <YAxis {...axisProps} width={40} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: number) => [formatTooltip ? formatTooltip(value) : value, '']}
        />
        <Area
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          animationDuration={800}
          dot={false}
          activeDot={{ r: 4, stroke: color, strokeWidth: 2, fill: '#fff' }}
        />
      </AreaChart>
    </ChartContainer>
  );
});

// ─── Line Chart ───

interface LineChartWidgetProps {
  data: ChartData;
  dataKey: string;
  xKey: string;
  color?: string;
  height?: number;
  formatTooltip?: (value: number) => string;
  formatXAxis?: (value: string) => string;
  showGradient?: boolean;
}

export const LineChartWidget = memo(function LineChartWidget({
  data,
  dataKey,
  xKey,
  color = COLORS.accent[500],
  height = 220,
  formatTooltip,
  formatXAxis,
}: LineChartWidgetProps) {
  return (
    <ChartContainer height={height}>
      <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
        <CartesianGrid {...gridProps} />
        <XAxis dataKey={xKey} {...axisProps} tickFormatter={formatXAxis} />
        <YAxis {...axisProps} width={40} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: number) => [formatTooltip ? formatTooltip(value) : value, '']}
        />
        <Line
          type="monotone"
          dataKey={dataKey}
          stroke={color}
          strokeWidth={2}
          animationDuration={800}
          dot={false}
          activeDot={{ r: 4, stroke: color, strokeWidth: 2, fill: '#fff' }}
        />
      </LineChart>
    </ChartContainer>
  );
});

// ─── Horizontal Bar Chart (for funnel) ───

interface HBarChartWidgetProps {
  data: ChartData;
  dataKey: string;
  nameKey: string;
  colors?: string[];
  height?: number;
  formatTooltip?: (value: number) => string;
}

export const HBarChartWidget = memo(function HBarChartWidget({
  data,
  dataKey,
  nameKey,
  colors,
  height = 220,
  formatTooltip,
}: HBarChartWidgetProps) {
  const defaultColors = [
    COLORS.accent[400],
    COLORS.accent[500],
    COLORS.accent[600],
    COLORS.accent[700],
    '#047857',
    '#064e3b',
  ];
  const barColors = colors ?? defaultColors;

  return (
    <ChartContainer height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 4, bottom: 0, left: 60 }}>
        <CartesianGrid {...gridProps} horizontal={false} vertical />
        <XAxis type="number" {...axisProps} />
        <YAxis type="category" dataKey={nameKey} {...axisProps} width={55} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value: number) => [formatTooltip ? formatTooltip(value) : value, '']}
        />
        <Bar dataKey={dataKey} animationDuration={800} radius={[0, 4, 4, 0]}>
          {data.map((_, i) => (
            <Cell key={i} fill={barColors[i % barColors.length]} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
});

// ─── Donut/Pie Chart ───

interface DonutChartWidgetProps {
  data: { name: string; value: number; color: string }[];
  height?: number;
  innerRadius?: number;
  outerRadius?: number;
}

export const DonutChartWidget = memo(function DonutChartWidget({
  data,
  height = 220,
  innerRadius = 55,
  outerRadius = 80,
}: DonutChartWidgetProps) {
  return (
    <ChartContainer height={height}>
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          innerRadius={innerRadius}
          outerRadius={outerRadius}
          dataKey="value"
          animationDuration={800}
          stroke="none"
          paddingAngle={2}
        >
          {data.map((entry, i) => (
            <Cell key={i} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip contentStyle={tooltipStyle} />
      </PieChart>
    </ChartContainer>
  );
});

