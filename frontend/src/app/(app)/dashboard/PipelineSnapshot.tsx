'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';

interface DashboardStats {
  totalPipelineValue: number;
  totalPipelineChange: number;
  dealsThisWeek: number;
  proposalsSent7d: number;
  winRate30d: number;
  winRateSampleSize: number;
}

interface PipelineSnapshotProps {
  stats: DashboardStats | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}

function formatCurrency(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

interface StatCardProps {
  label: string;
  value: string;
  subtitle: string;
}

function StatCard({ label, value, subtitle }: StatCardProps) {
  return (
    <div className="rounded-card border border-slate-200 bg-white p-4">
      <Typography variant="caption" className="text-slate-500">
        {label}
      </Typography>
      <Typography variant="h2" className="mt-1">
        {value}
      </Typography>
      <Typography variant="bodyXs" className="mt-0.5 text-slate-500">
        {subtitle}
      </Typography>
    </div>
  );
}

export default function PipelineSnapshot({ stats, loading, error, onRetry }: PipelineSnapshotProps) {
  const t = useTranslations('dashboard.stats');

  if (error) {
    return (
      <section aria-label={t('title')}>
        <Typography variant="h3">{t('title')}</Typography>
        <div className="mt-3 rounded-card border border-red-200 bg-red-50 p-4" role="alert">
          <Typography variant="bodySm" className="text-red-700">
            {t('error')}
          </Typography>
          <button onClick={onRetry} className="mt-2 underline">
            <Typography variant="bodySm" as="span" className="font-medium text-red-700">
              {t('retry')}
            </Typography>
          </button>
        </div>
      </section>
    );
  }

  if (loading || !stats) {
    return (
      <section aria-label={t('title')}>
        <Typography variant="h3">{t('title')}</Typography>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-card bg-slate-100" />
          ))}
        </div>
      </section>
    );
  }

  const changePrefix = stats.totalPipelineChange > 0 ? '+' : '';
  const changeText = t('totalValueChange', {
    change: `${changePrefix}${stats.totalPipelineChange}`,
  });

  return (
    <section aria-label={t('title')}>
      <Typography variant="h3">{t('title')}</Typography>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('totalValue')}
          value={formatCurrency(stats.totalPipelineValue)}
          subtitle={changeText}
        />
        <StatCard
          label={t('dealsThisWeek')}
          value={String(stats.dealsThisWeek)}
          subtitle={t('dealsThisWeekSub')}
        />
        <StatCard
          label={t('proposalsSent')}
          value={String(stats.proposalsSent7d)}
          subtitle={t('proposalsSentSub')}
        />
        <StatCard
          label={t('winRate')}
          value={`${stats.winRate30d}%`}
          subtitle={t('winRateSub', { count: stats.winRateSampleSize })}
        />
      </div>
    </section>
  );
}
