/* eslint-disable no-restricted-syntax */
'use client';

import { memo, type ReactNode } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from 'recharts';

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

// Shared tooltip style
const tooltipStyle = {
  backgroundColor: '#fff',
  border: '1px solid #e2e8f0',
  borderRadius: '0.5rem',
  boxShadow: '0 4px 8px -2px rgb(0 0 0 / 0.08)',
  padding: '8px 12px',
  fontSize: '0.75rem',
};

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
