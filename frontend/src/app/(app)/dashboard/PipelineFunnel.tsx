'use client';

import { memo } from 'react';
import Card, { CardContent } from '@/components/Card';
import { COLORS } from '@/lib/designTokens';

interface FunnelStage {
  stage: string;
  count: number;
  value: number;
}

interface PipelineFunnelProps {
  data: FunnelStage[];
}

const stageColors = [
  COLORS.accent[300],
  COLORS.accent[400],
  COLORS.accent[500],
  COLORS.accent[600],
  COLORS.accent[700],
  COLORS.accent[800],
];

function formatValue(cents: number): string {
  const d = cents / 100;
  if (d >= 1_000_000) return `$${(d / 1_000_000).toFixed(1)}M`;
  if (d >= 1_000) return `$${(d / 1_000).toFixed(1)}k`;
  return `$${d.toFixed(0)}`;
}

const PipelineFunnel = memo(function PipelineFunnel({ data }: PipelineFunnelProps) {
  if (!data || data.length === 0) return null;

  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const totalDeals = data.reduce((s, d) => s + d.count, 0);

  return (
    <Card padding="none">
      <div className="px-6 pt-5">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
          Pipeline Funnel
        </p>
        <p className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
          {totalDeals}
          <span className="ml-1.5 text-sm font-medium text-slate-400">deals</span>
        </p>
      </div>
      <CardContent className="pt-3">
        <div className="space-y-3">
          {data.map((stage, i) => {
            const pct = maxCount > 0 ? (stage.count / maxCount) * 100 : 0;
            const color = stageColors[i % stageColors.length];

            return (
              <div key={stage.stage}>
                <div className="mb-1 flex items-center justify-between gap-2 min-w-0">
                  <span className="text-xs font-medium text-slate-600 truncate">{stage.stage}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs font-semibold text-slate-700 tabular-nums">
                      {stage.count}
                    </span>
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      {formatValue(stage.value)}
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-700 ease-out"
                    style={{
                      width: `${Math.max(pct, 3)}%`,
                      backgroundColor: color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
});

export default PipelineFunnel;
