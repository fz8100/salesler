'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';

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

interface ListResponse {
  items: AuditEntry[];
  cursor?: string;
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

  const [items, setItems] = useState<AuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [workspace, setWorkspace] = useState('');
  const [eventType, setEventType] = useState('');

  const loadData = useCallback(async (append = false, c?: string) => {
    if (!append) setLoading(true);
    else setLoadingMore(true);
    setError(false);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (workspace) params.set('workspace', workspace);
      if (eventType) params.set('type', eventType);
      if (c) params.set('cursor', c);
      const res = await apiClient.get<ListResponse>(`/admin/audit?${params}`);
      setItems(append ? (prev) => [...prev, ...res.items] : res.items);
      setCursor(res.cursor);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [workspace, eventType]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <section className="space-y-4 p-6">
      <Typography variant="h1">{t('title')}</Typography>

      <div className="flex flex-wrap gap-3">
        <Input
          placeholder={t('searchPlaceholder')}
          value={workspace}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setWorkspace(e.target.value)}
          className="w-64"
        />
        <select
          value={eventType}
          onChange={(e) => setEventType(e.target.value)}
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          aria-label={t('filterType')}
        >
          <option value="">{t('filterAll')}</option>
          {EVENT_TYPES.map((et) => (
            <option key={et} value={et}>{et}</option>
          ))}
        </select>
      </div>

      {error && (
        <Card className="p-6 text-center">
          <Typography variant="bodyMd" className="text-red-500" role="alert">{te('loadFailed')}</Typography>
        </Card>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className="p-8 text-center">
          <Typography variant="bodySm" className="text-slate-400">{t('empty')}</Typography>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.timestamp')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.user')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.event')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.description')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={entry.auditLogId} className="border-b border-slate-50">
                    <td className="px-4 py-2">
                      <Typography variant="bodyXs" className="whitespace-nowrap text-slate-500">
                        {new Date(entry.timestamp).toLocaleString()}
                      </Typography>
                    </td>
                    <td className="px-4 py-2">
                      <Typography variant="bodySm">{entry.userName ?? entry.userId}</Typography>
                    </td>
                    <td className="px-4 py-2">
                      <Typography variant="bodyXs" as="span" className="rounded bg-slate-100 px-2 py-0.5">
                        {entry.eventType}
                      </Typography>
                    </td>
                    <td className="px-4 py-2">
                      <Typography variant="bodySm" className="text-slate-600">
                        {entry.humanDescription ?? '-'}
                      </Typography>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {items.map((entry) => (
              <li key={entry.auditLogId} className="px-4 py-3">
                <div className="flex items-center justify-between">
                  <Typography variant="bodyXs" as="span" className="rounded bg-slate-100 px-2 py-0.5">
                    {entry.eventType}
                  </Typography>
                  <Typography variant="bodyXs" className="text-slate-400">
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
            <div className="border-t border-slate-100 p-3 text-center">
              <Button variant="ghost" size="sm" loading={loadingMore} onClick={() => loadData(true, cursor)}>
                {t('loadMore')}
              </Button>
            </div>
          )}
        </Card>
      )}
    </section>
  );
}
