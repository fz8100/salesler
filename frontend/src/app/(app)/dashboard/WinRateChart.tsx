'use client';

import { memo } from 'react';
import Card, { CardContent } from '@/components/Card';
import Sparkline from '@/components/Sparkline';
import { COLORS } from '@/lib/designTokens';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface WinRateTrendPoint {
  week: string;
  rate: number;
}

interface WinRateChartProps {
  data: WinRateTrendPoint[];
  currentRate: number;
}

const WinRateChart = memo(function WinRateChart({ data, currentRate }: WinRateChartProps) {
  if (!data || data.length === 0) return null;

  const rates = data.map((d) => d.rate);
  const hasData = rates.some((r) => r > 0);

  const avgPrior = rates.slice(0, -4).reduce((s, r) => s + r, 0) / Math.max(rates.slice(0, -4).length, 1);
  const avgRecent = rates.slice(-4).reduce((s, r) => s + r, 0) / Math.max(rates.slice(-4).length, 1);
  const change = avgPrior > 0 ? Math.round(((avgRecent - avgPrior) / avgPrior) * 100) : 0;
  const isUp = change >= 0;

  return (
    <Card padding="none">
      <CardContent>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Win Rate
            </p>
            {hasData ? (
              <>
                <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {currentRate}%
                </p>
                <div className="mt-1 flex items-center gap-1">
                  <span
                    className={`inline-flex items-center gap-0.5 text-xs font-semibold ${isUp ? 'text-emerald-600' : 'text-red-500'}`}
                  >
                    {isUp ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                    {isUp ? '+' : ''}{change}%
                  </span>
                  <span className="text-[10px] text-slate-400">12 weeks</span>
                </div>
              </>
            ) : (
              <>
                <p className="mt-1 text-2xl font-bold tracking-tight text-slate-400 tabular-nums">
                  —
                </p>
                <p className="mt-1 text-[10px] text-slate-400">
                  Close your first deal to see trends
                </p>
              </>
            )}
          </div>
          {hasData && (
            <div className="w-20">
              <Sparkline
                data={rates}
                color={COLORS.accent[500]}
                height={40}
                showArea
                strokeWidth={1.5}
              />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
});

export default WinRateChart;
