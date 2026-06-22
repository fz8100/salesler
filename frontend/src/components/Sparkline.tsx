'use client';

import { memo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  Area,
  AreaChart,
} from 'recharts';
import { COLORS } from '@/lib/designTokens';

interface SparklineProps {
  data: number[];
  color?: string;
  height?: number;
  width?: string;
  strokeWidth?: number;
  showArea?: boolean;
  animated?: boolean;
}

const Sparkline = memo(function Sparkline({
  data,
  color = COLORS.primary[500],
  height = 40,
  width = '100%',
  strokeWidth = 2,
  showArea = false,
  animated = true,
}: SparklineProps) {
  const chartData = data.map((value, index) => ({ index, value }));

  if (showArea) {
    return (
      <ResponsiveContainer width={width} height={height}>
        <AreaChart data={chartData}>
          <defs>
            <linearGradient id={`sparkArea-${color}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.2} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={strokeWidth}
            fill={`url(#sparkArea-${color})`}
            isAnimationActive={animated}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    );
  }

  return (
    <ResponsiveContainer width={width} height={height}>
      <LineChart data={chartData}>
        <Line
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={strokeWidth}
          dot={false}
          isAnimationActive={animated}
        />
      </LineChart>
    </ResponsiveContainer>
  );
});

export default Sparkline;
