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

export default function PipelineSnapshot({ stats, loading, error, onRetry }: PipelineSnapshotProps) {
  const t = useTranslations('dashboard.stats');

  if (error) {
    return (
      <section aria-label={t('title')}>
        <Typography variant="h3">{t('title')}</Typography>
        <div className="mt-3 rounded-xl border-2 border-red-200 bg-red-50 p-4" role="alert">
          <Typography variant="bodySm" className="text-red-700">
            {t('error')}
          </Typography>
          <Button variant="danger" size="sm" onClick={onRetry} className="mt-2">
            {t('retry')}
          </Button>
        </div>
      </section>
    );
  }

  if (loading || !stats) {
    return (
      <section aria-label={t('title')}>
        <Typography variant="h3">{t('title')}</Typography>
        <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <StatCard key={i} title="" value="" loading />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t('title')}>
      <Typography variant="h3">{t('title')}</Typography>
      <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          title={t('totalValue')}
          value={formatCurrency(stats.totalPipelineValue)}
          icon={<DollarSign className="h-6 w-6" />}
          colorScheme="emerald"
          trend={{
            value: stats.totalPipelineChange,
            label: t('totalValueChange', { change: `${stats.totalPipelineChange > 0 ? '+' : ''}${stats.totalPipelineChange}` }),
          }}
        />
        <StatCard
          title={t('dealsThisWeek')}
          value={String(stats.dealsThisWeek)}
          icon={<TrendingUp className="h-6 w-6" />}
          colorScheme="blue"
        />
        <StatCard
          title={t('proposalsSent')}
          value={String(stats.proposalsSent7d)}
          icon={<FileText className="h-6 w-6" />}
          colorScheme="purple"
        />
        <StatCard
          title={t('winRate')}
          value={`${stats.winRate30d}%`}
          icon={<Target className="h-6 w-6" />}
          colorScheme="amber"
        />
      </div>
    </section>
  );
}
