'use client';

import { memo } from 'react';
import Typography from '@/components/Typography';
import Card, { CardContent } from '@/components/Card';
import { COLORS } from '@/lib/designTokens';

interface FunnelStage {
  stage: string;
  count: number;
  value: number;
}

interface StageConversion {
  from: string;
  to: string;
  rate: number;
  fromCount: number;
  toCount: number;
}

interface DealVelocity {
  stage: string;
  avgDays: number;
  dealCount: number;
}

interface PipelineFunnelProps {
  data: FunnelStage[];
  stageConversion?: StageConversion[];
  dealVelocity?: DealVelocity[];
}

const stageColors = [
  COLORS.primary[300],
  COLORS.primary[400],
  COLORS.primary[500],
  COLORS.primary[600],
  COLORS.primary[700],
  COLORS.primary[800],
];

function formatValue(cents: number): string {
  const d = cents / 100;
  if (d >= 1_000_000) return `$${(d / 1_000_000).toFixed(1)}M`;
  if (d >= 1_000) return `$${(d / 1_000).toFixed(1)}k`;
  return `$${d.toFixed(0)}`;
}

const PipelineFunnel = memo(function PipelineFunnel({ data, stageConversion, dealVelocity }: PipelineFunnelProps) {
  if (!data || data.length === 0) return null;

  const maxCount = Math.max(...data.map((d) => d.count), 1);
  const totalDeals = data.reduce((s, d) => s + d.count, 0);

  return (
    <Card padding="none" className="p-5">
      <div>
        <Typography variant="overline" className="text-slate-400">
          Pipeline Funnel
        </Typography>
        <Typography as="div" variant="bodyLg" className="mt-1 text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
          {totalDeals}
          <Typography as="span" variant="bodySm" className="ml-1.5 font-medium text-slate-400">deals</Typography>
        </Typography>
      </div>
      <CardContent>
        <div className="space-y-2">
          {data.map((stage, i) => {
            const pct = maxCount > 0 ? (stage.count / maxCount) * 100 : 0;
            const color = stageColors[i % stageColors.length];
            const conversion = stageConversion?.[i];

            return (
              <div key={stage.stage}>
                <div className="mb-1 flex items-center justify-between gap-2 min-w-0">
                  <Typography variant="bodyXs" className="font-medium text-slate-600 truncate">{stage.stage}</Typography>
                  <div className="flex shrink-0 items-center gap-2">
                    <Typography variant="bodyXs" className="font-semibold text-slate-700 tabular-nums">
                      {stage.count}
                    </Typography>
                    <Typography variant="caption" className="text-xs text-slate-400 tabular-nums">
                      {formatValue(stage.value)}
                    </Typography>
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
                {/* Stage conversion arrow between non-terminal stages */}
                {conversion && i < data.length - 1 && (
                  <div className="flex items-center justify-center py-1">
                    <Typography variant="caption" className="text-emerald-600 font-medium">
                      &rarr; {conversion.rate}% &rarr;
                    </Typography>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Deal Velocity section */}
        {dealVelocity && dealVelocity.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <Typography variant="caption" className="text-slate-400 mb-2 block">
              Average Time in Stage
            </Typography>
            <div className="flex flex-wrap gap-1.5">
              {dealVelocity.map((dv) => (
                <span
                  key={dv.stage}
                  className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                >
                  <Typography variant="caption" className="text-slate-500">{dv.stage}: </Typography>
                  <Typography variant="caption" className="ml-0.5 font-medium text-slate-700">
                    {dv.avgDays}d avg
                  </Typography>
                </span>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
});

export default PipelineFunnel;
