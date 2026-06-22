'use client';

import { memo } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Card, { CardContent } from '@/components/Card';
import { formatCompactCurrency, formatRelativeDate } from '@/lib/format';
import { Trophy } from 'lucide-react';

interface WinItem {
  dealId: string;
  name: string;
  value: number;
  wonLostAt: string;
}

interface RecentWinsProps {
  wins: WinItem[] | undefined;
}

const RecentWins = memo(function RecentWins({ wins }: RecentWinsProps) {
  const t = useTranslations('dashboard.recentWins');
  const list = wins ?? [];

  return (
    <Card padding="none">
      <CardContent>
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <Typography variant="overline">{t('title')}</Typography>
        </div>

        {list.length === 0 ? (
          <Typography variant="bodySm" className="mt-3 text-neutral-400">
            {t('empty')}
          </Typography>
        ) : (
          <div className="mt-3 space-y-2">
            {list.map((win) => (
              <div
                key={win.dealId}
                className="flex items-center justify-between rounded-xl border border-green-100 bg-green-50/50 px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <Typography variant="bodySm" className="truncate font-medium text-neutral-900">
                    {win.name}
                  </Typography>
                  <Typography variant="caption" className="text-neutral-400">
                    {t('wonOn', { date: formatRelativeDate(win.wonLostAt, 'days') })}
                  </Typography>
                </div>
                <Typography variant="bodySm" className="ml-3 font-semibold tabular-nums text-success">
                  {formatCompactCurrency(win.value)}
                </Typography>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
});

export default RecentWins;
