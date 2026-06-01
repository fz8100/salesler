'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';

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

function getEventIcon(eventType: string): string {
  if (eventType.startsWith('deal')) return '📊';
  if (eventType.startsWith('contact')) return '👤';
  if (eventType.startsWith('proposal')) return '📄';
  if (eventType.startsWith('stage')) return '➡️';
  return '🔔';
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
      if (basePath) {
        router.push(`${basePath}/${item.entityId}`);
      }
    }
  };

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

  if (loading) {
    return (
      <section aria-label={t('title')}>
        <Typography variant="h3">{t('title')}</Typography>
        <div className="mt-3 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t('title')}>
      <Typography variant="h3">{t('title')}</Typography>

      {activities.length === 0 ? (
        <div className="mt-3 rounded-card border border-slate-200 bg-white p-6 text-center">
          <Typography variant="bodySm" className="text-slate-500">
            {t('empty')}
          </Typography>
        </div>
      ) : (
        <>
          <ul className="mt-3 space-y-1">
            {activities.map((item) => {
              const isClickable = !!(item.entityType && item.entityId && ENTITY_ROUTES[item.entityType]);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleClick(item)}
                    disabled={!isClickable}
                    className={`flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left ${
                      isClickable ? 'cursor-pointer hover:bg-slate-50' : 'cursor-default'
                    }`}
                  >
                    <span className="mt-0.5 flex-shrink-0 text-base" aria-hidden="true">
                      {getEventIcon(item.eventType)}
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
              className="inline-block"
            >
              <Typography variant="bodySm" as="span" className="text-blue-600 hover:underline">
                {t('viewAll')}
              </Typography>
            </button>
          </div>
        </>
      )}
    </section>
  );
}
