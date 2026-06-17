'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';
import Card, { CardContent } from '@/components/Card';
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
  liveIds?: Set<string>;
}

const ENTITY_ROUTES: Record<string, string> = {
  deal: '/deals',
  contact: '/contacts',
  proposal: '/proposals',
};

/* Round colored circles like the Dribbble transaction lists */
function getEventIconConfig(eventType: string): { icon: React.ReactNode; bg: string } {
  if (eventType.startsWith('deal')) return { icon: <DollarSign className="h-4 w-4" />, bg: 'bg-emerald-50 text-emerald-600' };
  if (eventType.startsWith('contact')) return { icon: <User className="h-4 w-4" />, bg: 'bg-blue-50 text-blue-600' };
  if (eventType.startsWith('proposal')) return { icon: <FileText className="h-4 w-4" />, bg: 'bg-purple-50 text-purple-600' };
  if (eventType.startsWith('stage')) return { icon: <ArrowRight className="h-4 w-4" />, bg: 'bg-amber-50 text-amber-600' };
  return { icon: <Bell className="h-4 w-4" />, bg: 'bg-slate-100 text-slate-500' };
}

function formatTimeAgo(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(dateStr).toLocaleDateString();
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
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{t('title')}</p>
        </div>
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
        <div className="px-6 pt-5">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{t('title')}</p>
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
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{t('title')}</p>
        {newCount > 0 && (
          <span className="inline-flex items-center rounded-full bg-accent-100 px-2 py-0.5 text-[10px] font-semibold text-accent-700 animate-fade-in-up">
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
                        isClickable ? 'cursor-pointer hover:bg-slate-50 hover:shadow-sm' : 'cursor-default',
                        isLive && 'animate-glow-pulse',
                      )}
                    >
                      {/* Round colored circle icon */}
                      <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full', bg)}>
                        {icon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Typography variant="bodySm" className="font-medium text-slate-700 truncate" truncate>
                            {item.description}
                          </Typography>
                          {isLive && (
                            <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-accent-500 animate-pulse-slow" />
                          )}
                        </div>
                        {item.userName && (
                          <Typography variant="bodyXs" className="text-slate-500 truncate mt-0.5">
                            {item.userName}
                          </Typography>
                        )}
                      </div>
                      {/* Right-aligned timestamp */}
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {formatTimeAgo(item.timestamp)}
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
                className="text-xs font-semibold text-accent-600 hover:text-accent-700 transition-colors"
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
