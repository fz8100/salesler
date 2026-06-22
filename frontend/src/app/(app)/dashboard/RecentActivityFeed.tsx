'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';
import Card, { CardContent } from '@/components/Card';
import Button from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import { cn } from '@/lib/cn';
import { formatRelativeDate } from '@/lib/format';
import { DollarSign, User, FileText, ArrowRight, Bell, Activity } from 'lucide-react';

interface ActivityItem {
  id: string;
  eventType: string;
  description: string;
  entityType?: string;
  entityId?: string;
  userName?: string;
  timestamp: string;
}

interface RecentActivityFeedProps {
  activities: ActivityItem[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  liveIds?: Set<string>;
}

const ENTITY_ROUTES: Record<string, string> = {
  deal: '/deals',
  contact: '/contacts',
  proposal: '/proposals',
};

function getEventIconConfig(eventType: string): { icon: React.ReactNode; bg: string } {
  if (eventType.startsWith('deal')) return { icon: <DollarSign className="h-4 w-4" />, bg: 'icon-bg-emerald' };
  if (eventType.startsWith('contact')) return { icon: <User className="h-4 w-4" />, bg: 'icon-bg-blue' };
  if (eventType.startsWith('proposal')) return { icon: <FileText className="h-4 w-4" />, bg: 'icon-bg-purple' };
  if (eventType.startsWith('stage')) return { icon: <ArrowRight className="h-4 w-4" />, bg: 'icon-bg-amber' };
  return { icon: <Bell className="h-4 w-4" />, bg: 'bg-neutral-100 text-neutral-500 rounded-full' };
}

export default function RecentActivityFeed({
  activities,
  loading,
  error,
  onRetry,
  liveIds,
}: RecentActivityFeedProps) {
  const t = useTranslations('dashboard.activity');
  const router = useRouter();

  const newCount = liveIds ? liveIds.size : 0;

  const handleClick = (item: ActivityItem) => {
    if (item.entityType && item.entityId) {
      const basePath = ENTITY_ROUTES[item.entityType];
      if (basePath) router.push(`${basePath}/${item.entityId}`);
    }
  };

  if (error) {
    return (
      <Card padding="none">
        <div className="px-6 pt-5">
          <Typography variant="overline" className="text-neutral-400">{t('title')}</Typography>
        </div>
        <CardContent>
          <div className="rounded-xl border-2 border-danger-bg bg-danger-bg p-4" role="alert">
            <Typography variant="bodySm" className="text-danger">{t('error')}</Typography>
            <Button variant="danger" size="sm" onClick={onRetry} className="mt-2">{t('retry')}</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card padding="none">
        <div className="px-6 pt-5">
          <Typography variant="overline" className="text-neutral-400">{t('title')}</Typography>
        </div>
        <CardContent>
          <div className="space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-9 w-9 animate-shimmer rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-3/4 animate-shimmer rounded" />
                  <div className="h-3 w-1/3 animate-shimmer rounded" />
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card padding="none">
      <div className="flex items-center justify-between px-6 pt-5">
        <Typography variant="overline" className="text-neutral-400">{t('title')}</Typography>
        {newCount > 0 && (
          <span className="inline-flex items-center rounded-full bg-primary-100 px-2 py-0.5 text-[10px] font-semibold text-primary-700 animate-fade-in-up">
            {newCount} new
          </span>
        )}
      </div>
      <CardContent>
        {activities.length === 0 ? (
          <EmptyState icon={<Activity className="h-5 w-5" />} title={t('empty')} compact />
        ) : (
          <>
            <ul className="space-y-1">
              {activities.map((item) => {
                const isClickable = !!(item.entityType && item.entityId && ENTITY_ROUTES[item.entityType]);
                const { icon, bg } = getEventIconConfig(item.eventType);
                const isLive = liveIds?.has(item.id);
                return (
                  <li key={item.id} className={cn(isLive && 'animate-slide-in-left')}>
                    <button
                      type="button"
                      onClick={() => handleClick(item)}
                      disabled={!isClickable}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all duration-200',
                        isClickable ? 'cursor-pointer hover:bg-neutral-50 hover:shadow-sm' : 'cursor-default',
                        isLive && 'animate-glow-pulse',
                      )}
                    >
                      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', bg)}>
                        {icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Typography variant="bodySm" className="font-medium text-neutral-700 truncate" truncate>
                            {item.description}
                          </Typography>
                          {isLive && (
                            <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-primary-500 animate-pulse-slow" />
                          )}
                        </div>
                        {item.userName && (
                          <Typography variant="bodyXs" className="text-neutral-500 truncate mt-0.5">
                            {item.userName}
                          </Typography>
                        )}
                      </div>
                      <span className="shrink-0 text-[11px] text-neutral-400">
                        {formatRelativeDate(item.timestamp)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => router.push('/settings/audit-log')}
                className="text-xs font-semibold text-primary-600 hover:text-primary-700 transition-colors"
              >
                View all activity →
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
