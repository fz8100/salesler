'use client';

import { memo } from 'react';
import Typography from '@/components/Typography';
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

const CIRCUMFERENCE = 2 * Math.PI * 40;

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
            <Typography variant="overline" className="text-slate-400">
              Win Rate
            </Typography>
            {hasData ? (
              <div className="mt-1 flex items-center gap-3">
                {/* SVG Progress Ring */}
                <svg viewBox="0 0 100 100" className="h-16 w-16 -rotate-90">
                  <circle
                    cx="50" cy="50" r="40"
                    fill="none" stroke="currentColor" strokeWidth="8"
                    className="text-slate-200"
                  />
                  <circle
                    cx="50" cy="50" r="40"
                    fill="none" stroke="currentColor" strokeWidth="8"
                    strokeDasharray={`${CIRCUMFERENCE}`}
                    strokeDashoffset={`${CIRCUMFERENCE * (1 - currentRate / 100)}`}
                    strokeLinecap="round"
                    className="text-primary-500"
                  />
                </svg>
                {/* Center percentage */}
                <div>
                  <Typography variant="bodyLg" className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                    {currentRate}%
                  </Typography>
                  <div className="mt-1 flex items-center gap-1">
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs font-semibold ${isUp ? 'text-emerald-600' : 'text-red-500'}`}
                    >
                      {isUp ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {isUp ? '+' : ''}{change}%
                    </span>
                    <Typography variant="caption" className="text-[10px] text-slate-400">12 weeks</Typography>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <Typography variant="bodyLg" className="mt-1 text-2xl font-bold tracking-tight text-slate-400 tabular-nums">
                  —
                </Typography>
                <Typography variant="caption" className="mt-1 text-[10px] text-slate-400">
                  Close your first deal to see trends
                </Typography>
              </>
            )}
          </div>
          {hasData && (
            <div className="w-20 self-end">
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
