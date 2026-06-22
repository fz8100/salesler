/* eslint-disable no-restricted-syntax */
'use client';

import { memo, type ReactNode } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';
import { COLORS } from '@/lib/designTokens';

interface ChartContainerProps {
  height?: number;
  children: ReactNode;
  className?: string;
}

function ChartContainer({ height = 220, children, className }: ChartContainerProps) {
  return (
    <div className={className}>
      <ResponsiveContainer width="100%" height={height}>
        {children as React.ReactElement}
      </ResponsiveContainer>
    </div>
  );
}

// Shared tooltip style — dark rounded rectangle
const tooltipStyle = {
  backgroundColor: COLORS.neutral[900],
  border: 'none',
  borderRadius: '12px',
  boxShadow: '0 10px 40px -10px rgba(0,0,0,0.2)',
  padding: '8px 14px',
  fontSize: '0.75rem',
  color: COLORS.darkCardText,
};

// ─── Thick Donut Chart ───

interface DonutChartWidgetProps {
  data: { name: string; value: number; color: string }[];
  height?: number;
  innerRadius?: number;
  outerRadius?: number;
}

export const DonutChartWidget = memo(function DonutChartWidget({
  data,
  height = 220,
  innerRadius = 60,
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
          paddingAngle={3}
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

// ─── Chart color presets (purple-first palette) ───

export const CHART_COLORS = {
  purple: COLORS.chart.purple,
  blue: COLORS.chart.blue,
  orange: COLORS.chart.orange,
  teal: COLORS.chart.teal,
  amber: COLORS.chart.amber,
  neutral: {
    200: COLORS.neutral[200],
    300: COLORS.neutral[300],
    700: COLORS.neutral[700],
    900: COLORS.neutral[900],
  },
};

// Preset arrays for common chart usage
export const CHART_PALETTE = [
  CHART_COLORS.purple,
  CHART_COLORS.blue,
  CHART_COLORS.orange,
  CHART_COLORS.teal,
  CHART_COLORS.amber,
];

export { ChartContainer };
