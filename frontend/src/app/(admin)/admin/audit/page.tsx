'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useListAdminAuditQuery, useLazyListAdminAuditQuery } from '@/store/api/adminApi';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import { Search, Activity } from 'lucide-react';

interface AuditEntry {
  auditLogId: string;
  workspaceId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  eventType: string;
  humanDescription?: string;
  timestamp: string;
}

const EVENT_TYPES = [
  'auth.login', 'auth.login_failed', 'auth.logout',
  'admin.access_denied', 'admin.workspace_suspended', 'admin.workspace_unsuspended',
  'admin.user_locked', 'admin.user_unlocked', 'admin.force_password_reset',
  'deal.created', 'deal.updated', 'contact.created',
  'billing.tier_changed', 'billing.cancelled',
] as const;

export default function AdminAuditPage() {
  const t = useTranslations('admin.audit');
  const te = useTranslations('admin.errors');

  const [workspace, setWorkspace] = useState('');
  const [debouncedWorkspace, setDebouncedWorkspace] = useState('');
  const [eventType, setEventType] = useState('');
  const [accumulatedItems, setAccumulatedItems] = useState<AuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loadingMore, setLoadingMore] = useState(false);

  // Debounce workspace filter
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedWorkspace(workspace);
      setCursor(undefined);
      setAccumulatedItems([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [workspace]);

  // Reset accumulated items when eventType changes
  useEffect(() => {
    setCursor(undefined);
    setAccumulatedItems([]);
  }, [eventType]);

  const { data, isLoading: loading, isError: error } = useListAdminAuditQuery({
    workspace: debouncedWorkspace || undefined,
    type: eventType || undefined,
    limit: 50,
  });

  const [triggerLoadMore] = useLazyListAdminAuditQuery();

  // Sync initial data into accumulated items
  useEffect(() => {
    if (data?.items) {
      setAccumulatedItems(data.items as unknown as AuditEntry[]);
      setCursor(data.cursor);
    }
  }, [data]);

  const handleLoadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await triggerLoadMore({
        workspace: debouncedWorkspace || undefined,
        type: eventType || undefined,
        cursor,
        limit: 50,
      }).unwrap();
      setAccumulatedItems((prev) => [...prev, ...(result.items as unknown as AuditEntry[])]);
      setCursor(result.cursor);
    } catch {
      // Silently fail on load more
    } finally {
      setLoadingMore(false);
    }
  };

  const items = accumulatedItems;

  return (
    <section className="space-y-4 p-6">
      <Typography variant="h1">{t('title')}</Typography>

      <div className="flex flex-wrap gap-3">
        <Input
          placeholder={t('searchPlaceholder')}
          value={workspace}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setWorkspace(e.target.value)}
          className="w-64"
          leftIcon={<Search className="h-4 w-4" />}
        />
        <select
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
          className="h-12 min-h-[48px] rounded-lg border-2 border-neutral-300 bg-white px-3 text-sm transition-all duration-200 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
          aria-label={t('filterType')}
        >
          <option value="">{t('filterAll')}</option>
          {EVENT_TYPES.map((et) => (
            <option key={et} value={et}>{et}</option>
          ))}
        </select>
      </div>

      {error && (
        <Card className="rounded-xl border-2 border-red-200 p-6 text-center">
          <Typography variant="bodyMd" className="text-red-500" role="alert">{te('loadFailed')}</Typography>
        </Card>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 animate-shimmer rounded-xl bg-neutral-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-8 w-8" />}
          title={t('empty')}
        />
      ) : (
        <Card className="overflow-hidden rounded-xl">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.timestamp')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.user')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.event')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.description')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.auditLogId} className="border-b border-neutral-50 transition-all duration-200 hover:bg-neutral-50">
                    <td className="px-4 py-2">
                      <Typography variant="bodyXs" className="whitespace-nowrap text-neutral-500">
                        {new Date(entry.timestamp).toLocaleString()}
                      </Typography>
                    </td>
                    <td className="px-4 py-2">
                      <Typography variant="bodySm">{entry.userName ?? entry.userId}</Typography>
                    </td>
                    <td className="px-4 py-2">
                      <Badge variant="default" size="sm">
                        {entry.eventType}
                      </Badge>
                    </td>
                    <td className="px-4 py-2">
                      <Typography variant="bodySm" className="text-neutral-600">
                        {entry.humanDescription ?? '-'}
                      </Typography>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="divide-y divide-neutral-100 md:hidden">
            {items.map((entry) => (
              <li key={entry.auditLogId} className="px-4 py-3 transition-all duration-200 hover:bg-neutral-50">
                <div className="flex items-center justify-between">
                  <Badge variant="default" size="sm">
                    {entry.eventType}
                  </Badge>
                  <Typography variant="bodyXs" className="text-neutral-400">
                    {new Date(entry.timestamp).toLocaleString()}
                  </Typography>
                </div>
                <Typography variant="bodySm" className="mt-1">
                  {entry.humanDescription ?? entry.userName ?? entry.userId}
                </Typography>
              </li>
            ))}
          </ul>

          {cursor && (
            <div className="border-t border-neutral-100 p-3 text-center">
              <Button variant="ghost" size="sm" loading={loadingMore} onClick={handleLoadMore}>
                {t('loadMore')}
              </Button>
            </div>
          )}
        </Card>
      )}
    </section>
  );
}
