'use client';

import { memo } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Card, { CardContent } from '@/components/Card';
import { Trophy } from 'lucide-react';

interface WinItem {
  dealId: string;
  name: string;
  value: number;
  wonLostAt: string;
}

interface RecentWinsProps {
  wins: WinItem[] | undefined;
  loading: boolean;
}

function formatCurrency(cents: number): string {
  const dollars = cents / 100;
  if (dollars >= 1_000_000) return `$${(dollars / 1_000_000).toFixed(1)}M`;
  if (dollars >= 1_000) return `$${(dollars / 1_000).toFixed(1)}k`;
  return `$${dollars.toFixed(0)}`;
}

function relativeDate(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const days = Math.floor(diff / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days}d ago`;
}

const RecentWins = memo(function RecentWins({ wins, loading }: RecentWinsProps) {
  const t = useTranslations('dashboard.recentWins');

  if (loading) {
    return (
      <Card padding="none">
        <CardContent>
          <div className="h-4 w-24 animate-shimmer rounded" />
          <div className="mt-3 space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-14 animate-shimmer rounded-lg" />
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  const list = wins ?? [];

  return (
    <Card padding="none">
      <CardContent>
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <Typography variant="overline">{t('title')}</Typography>
        </div>

        {list.length === 0 ? (
          <Typography variant="bodySm" className="mt-3 text-slate-400">
            {t('empty')}
          </Typography>
        ) : (
          <div className="mt-3 space-y-2">
            {list.map((win) => (
              <div
                key={win.dealId}
                className="flex items-center justify-between rounded-lg border border-emerald-100 bg-emerald-50/50 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <Typography variant="bodySm" className="truncate font-medium text-slate-900">
                    {win.name}
                  </Typography>
                  <Typography variant="caption" className="text-slate-400">
                    {t('wonOn', { date: relativeDate(win.wonLostAt) })}
                  </Typography>
                </div>
                <Typography variant="bodySm" className="ml-3 font-semibold tabular-nums text-emerald-600">
                  {formatCurrency(win.value)}
                </Typography>
              </div>
            ))}
            {list.length > 0 && list[0] && (
              <Typography variant="caption" className="block text-center text-slate-400">
                {'\u{1F389}'}
              </Typography>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
});

export default RecentWins;
