'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import StatCard from '@/components/StatCard';
import Button from '@/components/Button';
import { formatCompactCurrency } from '@/lib/format';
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
  forecastedRevenue: number;
  avgDealSize: number;
  avgCloseDays: number;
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

export default function PipelineSnapshot({ stats, loading, error, onRetry }: PipelineSnapshotProps) {
  const t = useTranslations('dashboard.stats');

  if (error) {
    return (
      <div className="rounded-[24px] border-2 border-danger-bg bg-danger-bg p-4" role="alert">
        <Typography variant="bodySm" className="text-danger">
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
      {/* Revenue — Gradient card */}
      <StatCard
        title={t('totalValue')}
        value={formatCompactCurrency(stats.totalPipelineValue)}
        primaryLabel="Total Pipeline"
        icon={<DollarSign className="h-4 w-4" />}
        variant="gradient"
        trend={{
          value: stats.totalPipelineChange,
          label: 'vs last week',
        }}
        sparklineData={stats.revenueSparkline}
        secondaryMetrics={[
          { value: stats.openDealsCount, label: 'Open' },
          { value: stats.wonCount30d, label: 'Won' },
        ]}
      />

      {/* Customers — Dark card */}
      <StatCard
        title={t('dealsThisWeek')}
        value={String(stats.dealsThisWeek)}
        primaryLabel="New Deals This Week"
        icon={<TrendingUp className="h-4 w-4" />}
        variant="dark"
        sparklineData={stats.dealsSparkline}
        secondaryMetrics={[
          { value: stats.openDealsCount, label: 'Active' },
          { value: stats.wonCount30d, label: 'Won' },
          { value: stats.lostCount30d, label: 'Lost' },
        ]}
      />

      {/* Orders — Gradient card */}
      <StatCard
        title={t('proposalsSent')}
        value={String(stats.proposalsSent7d)}
        primaryLabel="Sent Last 7 Days"
        icon={<FileText className="h-4 w-4" />}
        variant="gradient"
        sparklineData={stats.proposalsSparkline}
        secondaryMetrics={[
          { value: stats.proposalBreakdown.draft, label: 'Draft' },
          { value: stats.proposalBreakdown.viewed, label: 'Viewed' },
          { value: stats.proposalBreakdown.accepted, label: 'Accepted', highlight: true },
        ]}
      />

      {/* Win Rate — White card */}
      <StatCard
        title={t('winRate')}
        value={hasClosedDeals ? `${stats.winRate30d}%` : '—'}
        primaryLabel={hasClosedDeals ? 'Last 30 Days' : 'Close deals to see your win rate'}
        icon={<Target className="h-4 w-4" />}
        variant="default"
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
