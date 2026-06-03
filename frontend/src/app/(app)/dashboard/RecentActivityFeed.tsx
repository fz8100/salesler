'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Button from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import { cn } from '@/lib/cn';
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
  return { icon: <Bell className="h-4 w-4" />, bg: 'icon-bg-blue' };
}

function formatTimeAgo(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  if (diffHr < 24) return `${diffHr}h`;
  if (diffDay < 7) return `${diffDay}d`;
  return new Date(dateStr).toLocaleDateString();
}

export default function RecentActivityFeed({
  activities,
  loading,
  error,
  onRetry,
}: RecentActivityFeedProps) {
  const t = useTranslations('dashboard.activity');
  const router = useRouter();

  const handleClick = (item: ActivityItem) => {
    if (item.entityType && item.entityId) {
      const basePath = ENTITY_ROUTES[item.entityType];
      if (basePath) router.push(`${basePath}/${item.entityId}`);
    }
  };

  if (error) {
    return (
      <Card padding="none">
        <CardHeader><CardTitle>{t('title')}</CardTitle></CardHeader>
        <CardContent>
          <div className="rounded-xl border-2 border-red-200 bg-red-50 p-4" role="alert">
            <Typography variant="bodySm" className="text-red-700">{t('error')}</Typography>
            <Button variant="danger" size="sm" onClick={onRetry} className="mt-2">{t('retry')}</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card padding="none">
        <CardHeader><CardTitle>{t('title')}</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3">
                <div className="h-8 w-8 animate-shimmer rounded-lg" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-4 w-3/4 animate-shimmer rounded" />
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
      <CardHeader><CardTitle>{t('title')}</CardTitle></CardHeader>
      <CardContent>
        {activities.length === 0 ? (
          <EmptyState icon={<Activity className="h-6 w-6" />} title={t('empty')} />
        ) : (
          <>
            <ul className="space-y-1">
              {activities.map((item) => {
                const isClickable = !!(item.entityType && item.entityId && ENTITY_ROUTES[item.entityType]);
                const { icon, bg } = getEventIconConfig(item.eventType);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleClick(item)}
                      disabled={!isClickable}
                      className={cn(
                        'flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-200',
                        isClickable ? 'cursor-pointer hover:bg-slate-50' : 'cursor-default',
                      )}
                    >
                      <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', bg)}>
                        {icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <Typography variant="bodySm" className="text-slate-700" truncate>
                          {item.description}
                        </Typography>
                        <Typography variant="bodyXs" className="text-slate-400">
                          {formatTimeAgo(item.timestamp)}
                          {item.userName ? ` · ${item.userName}` : ''}
                        </Typography>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 text-center">
              <button
                type="button"
                onClick={() => router.push('/settings/audit-log')}
                className="text-sm font-medium text-accent-600 hover:underline transition-colors"
              >
                {t('viewAll')}
              </button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
