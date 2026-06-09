'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import StatCard from '@/components/StatCard';
import Button from '@/components/Button';
import { DollarSign, TrendingUp, FileText, Target } from 'lucide-react';

interface DashboardStats {
  totalPipelineValue: number;
  totalPipelineChange: number;
  dealsThisWeek: number;
  proposalsSent7d: number;
  winRate30d: number;
  winRateSampleSize: number;
  openDealsCount: number;
  wonCount30d: number;
  lostCount30d: number;
  proposalBreakdown: {
    draft: number;
    sent: number;
    viewed: number;
    accepted: number;
    rejected: number;
  };
  dealsSparkline: number[];
  revenueSparkline: number[];
  proposalsSparkline: number[];
  winRateTrend: { week: string; rate: number }[];
}

interface PipelineSnapshotProps {
  stats: DashboardStats | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}

function formatCurrency(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(1)}M`;
  if (dollars >= 1_000) return `$${(dollars / 1_000).toFixed(1)}k`;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(dollars);
}

function formatCompactCurrency(cents: number): string {
  const dollars = cents / 100;
  if (Math.abs(dollars) >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(1)}M`;
  if (Math.abs(dollars) >= 10_000) return `$${(dollars / 1_000).toFixed(1)}K`;
  return formatCurrency(cents);
}

export default function PipelineSnapshot({ stats, loading, error, onRetry }: PipelineSnapshotProps) {
  const t = useTranslations('dashboard.stats');

  if (error) {
    return (
      <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4" role="alert">
        <Typography variant="bodySm" className="text-red-700">
          {t('error')}
        </Typography>
        <Button variant="danger" size="sm" onClick={onRetry} className="mt-2">
          {t('retry')}
        </Button>
      </div>
    );
  }

  if (loading || !stats) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 stagger-children">
        {Array.from({ length: 4 }).map((_, i) => (
          <StatCard key={i} title="" value="" loading />
        ))}
      </div>
    );
  }

  const winRateSparkline = stats.winRateTrend.map((w) => w.rate);
  const hasClosedDeals = stats.winRateSampleSize >= 3;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 stagger-children">
      {/* Pipeline Value */}
      <StatCard
        title={t('totalValue')}
        value={formatCurrency(stats.totalPipelineValue)}
        primaryLabel="Total Pipeline"
        icon={<DollarSign className="h-4 w-4" />}
        colorScheme="emerald"
        trend={{
          value: stats.totalPipelineChange,
          label: 'vs last week',
        }}
        sparklineData={stats.revenueSparkline}
        secondaryMetrics={[
          { value: stats.openDealsCount, label: 'Open' },
          { value: formatCompactCurrency(stats.totalPipelineValue - (stats.wonCount30d > 0 ? stats.totalPipelineValue : 0)), label: 'Pending', highlight: true },
        ]}
      />

      {/* Deals This Week */}
      <StatCard
        title={t('dealsThisWeek')}
        value={String(stats.dealsThisWeek)}
        primaryLabel="Last 7 Days"
        icon={<TrendingUp className="h-4 w-4" />}
        colorScheme="blue"
        sparklineData={stats.dealsSparkline}
        secondaryMetrics={[
          { value: stats.openDealsCount, label: 'Active' },
          { value: stats.wonCount30d, label: 'Won' },
          { value: stats.lostCount30d, label: 'Lost' },
        ]}
      />

      {/* Proposals Sent */}
      <StatCard
        title={t('proposalsSent')}
        value={String(stats.proposalsSent7d)}
        primaryLabel="Sent Last 7 Days"
        icon={<FileText className="h-4 w-4" />}
        colorScheme="purple"
        sparklineData={stats.proposalsSparkline}
        secondaryMetrics={[
          { value: stats.proposalBreakdown.draft, label: 'Draft' },
          { value: stats.proposalBreakdown.viewed, label: 'Viewed' },
          { value: stats.proposalBreakdown.accepted, label: 'Accepted', highlight: true },
        ]}
      />

      {/* Win Rate — neutral empty state when < 3 closed deals */}
      <StatCard
        title={t('winRate')}
        value={hasClosedDeals ? `${stats.winRate30d}%` : '—'}
        primaryLabel={hasClosedDeals ? 'Last 30 Days' : 'Close deals to see your win rate'}
        icon={<Target className="h-4 w-4" />}
        colorScheme={hasClosedDeals ? 'amber' : 'emerald'}
        sparklineData={hasClosedDeals ? winRateSparkline : undefined}
        secondaryMetrics={
          hasClosedDeals
            ? [
                { value: stats.wonCount30d, label: 'Won' },
                { value: stats.lostCount30d, label: 'Lost' },
                { value: stats.winRateSampleSize, label: 'Closed' },
              ]
            : [
                { value: stats.wonCount30d, label: 'Won' },
                { value: stats.lostCount30d, label: 'Lost' },
              ]
        }
      />
    </div>
  );
}
