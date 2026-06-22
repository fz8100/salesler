/* eslint-disable no-restricted-syntax */
'use client';

import { memo } from 'react';
import Typography from '@/components/Typography';
import Card, { CardContent } from '@/components/Card';
import { DonutChartWidget } from '@/components/Chart';
import { COLORS } from '@/lib/designTokens';

interface ProposalBreakdown {
  draft: number;
  sent: number;
  viewed: number;
  accepted: number;
  rejected: number;
}

interface ProposalDonutProps {
  data: ProposalBreakdown;
}

const statusColors: Record<string, string> = {
  draft: COLORS.neutral[400],
  sent: COLORS.chart.blue,
  viewed: COLORS.chart.amber,
  accepted: COLORS.chart.purple,
  rejected: COLORS.danger.DEFAULT,
};

const statusLabels: Record<string, string> = {
  draft: 'Draft',
  sent: 'Sent',
  viewed: 'Viewed',
  accepted: 'Accepted',
  rejected: 'Rejected',
};

const ProposalDonut = memo(function ProposalDonut({ data }: ProposalDonutProps) {
  const entries = Object.entries(data)
    .filter(([, v]) => v > 0)
    .map(([key, value]) => ({
      name: statusLabels[key] ?? key,
      value,
      color: statusColors[key] ?? COLORS.neutral[400],
    }));

  if (entries.length === 0) return null;

  const total = entries.reduce((sum, e) => sum + e.value, 0);

  if (entries.length === 1) {
    return (
      <Card padding="none">
        <div className="px-6 pt-5">
          <Typography variant="overline" className="text-neutral-400">
            Proposals
          </Typography>
        </div>
        <CardContent className="pb-5 pt-2">
          <Typography variant="bodyLg" className="text-2xl font-bold text-neutral-900 tabular-nums">{total}</Typography>
          <div className="mt-1 flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: entries[0]!.color }}
            />
            <Typography variant="bodySm" className="text-neutral-600">{entries[0]!.name}</Typography>
          </div>
          <div className="mt-3 flex items-center gap-1 text-[10px] text-neutral-400">
            {['Draft', 'Sent', 'Viewed', 'Accepted'].map((label, i) => (
              <span key={label} className="flex items-center gap-1">
                {i > 0 && <span>→</span>}
                <Typography variant="bodyXs" className={entries[0]!.name === label ? 'font-semibold text-neutral-600' : ''}>
                  {label}
                </Typography>
              </span>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card padding="none">
      <div className="px-6 pt-5">
        <Typography variant="overline" className="text-neutral-400">
          Proposals
        </Typography>
      </div>
      <CardContent className="pb-5 pt-2">
        <div className="relative">
          <DonutChartWidget
            data={entries}
            height={180}
            innerRadius={60}
            outerRadius={80}
          />
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <Typography variant="bodyLg" className="text-2xl font-bold text-neutral-900 tabular-nums">{total}</Typography>
            <Typography variant="caption" className="text-[10px] font-medium text-neutral-400">Total</Typography>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
          {entries.map((entry) => (
            <div key={entry.name} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                <Typography variant="bodyXs" className="text-neutral-500 truncate">{entry.name}</Typography>
              </div>
              <Typography variant="bodyXs" className="font-semibold text-neutral-700 tabular-nums">
                {entry.value}
              </Typography>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
});

export default ProposalDonut;
