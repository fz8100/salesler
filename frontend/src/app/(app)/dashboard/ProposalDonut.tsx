/* eslint-disable no-restricted-syntax */
'use client';

import { memo } from 'react';
import Card, { CardContent } from '@/components/Card';
import { DonutChartWidget } from '@/components/Chart';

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
  draft: '#94a3b8',
  sent: '#3b82f6',
  viewed: '#f59e0b',
  accepted: '#10b981',
  rejected: '#ef4444',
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
      color: statusColors[key] ?? '#94a3b8',
    }));

  if (entries.length === 0) return null;

  const total = entries.reduce((sum, e) => sum + e.value, 0);

  // When only 1 status exists, a donut is misleading — show as stat list instead
  if (entries.length === 1) {
    return (
      <Card padding="none">
        <div className="px-6 pt-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
            Proposals
          </p>
        </div>
        <CardContent className="pb-5 pt-2">
          <p className="text-2xl font-bold text-slate-900 tabular-nums">{total}</p>
          <div className="mt-1 flex items-center gap-2">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: entries[0]!.color }}
            />
            <span className="text-sm text-slate-600">{entries[0]!.name}</span>
          </div>
          {/* Show all statuses to hint at progression */}
          <div className="mt-3 flex items-center gap-1 text-[10px] text-slate-400">
            {['Draft', 'Sent', 'Viewed', 'Accepted'].map((label, i) => (
              <span key={label} className="flex items-center gap-1">
                {i > 0 && <span>→</span>}
                <span className={entries[0]!.name === label ? 'font-semibold text-slate-600' : ''}>
                  {label}
                </span>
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
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
          Proposals
        </p>
      </div>
      <CardContent className="pb-5 pt-2">
        {/* Donut with center label */}
        <div className="relative">
          <DonutChartWidget
            data={entries}
            height={180}
            innerRadius={55}
            outerRadius={76}
          />
          {/* Center value label */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{total}</span>
            <span className="text-[10px] font-medium text-slate-400">Total</span>
          </div>
        </div>

        {/* Legend grid */}
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
          {entries.map((entry) => (
            <div key={entry.name} className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                <span className="text-xs text-slate-500 truncate">{entry.name}</span>
              </div>
              <span className="text-xs font-semibold text-slate-700 tabular-nums">
                {entry.value}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
});

export default ProposalDonut;

