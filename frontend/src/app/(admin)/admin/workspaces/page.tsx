'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';

interface WorkspaceItem {
  workspaceId: string;
  name: string;
  ownerEmail: string;
  tier: string;
  status: 'active' | 'suspended';
  memberCount: number;
  createdAt: string;
}

interface ListResponse {
  items: WorkspaceItem[];
  cursor?: string;
}

const TIER_OPTIONS = ['', 'free', 'solo', 'pro', 'team'] as const;

export default function AdminWorkspacesPage() {
  const t = useTranslations('admin.workspaces');
  const te = useTranslations('admin.errors');
  const router = useRouter();

  const [items, setItems] = useState<WorkspaceItem[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [tier, setTier] = useState('');

  const loadData = useCallback(async (append = false, c?: string) => {
    if (!append) setLoading(true);
    else setLoadingMore(true);
    setError(false);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (search) params.set('q', search);
      if (tier) params.set('tier', tier);
      if (c) params.set('cursor', c);
      const res = await apiClient.get<ListResponse>(`/admin/workspaces?${params}`);
      setItems(append ? (prev) => [...prev, ...res.items] : res.items);
      setCursor(res.cursor);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [search, tier]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <section className="space-y-4 p-6">
      <Typography variant="h1">{t('title')}</Typography>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Input
          placeholder={t('searchPlaceholder')}
          value={search}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
          className="w-64"
        />
        <select
          value={tier}
          onChange={(e) => setTier(e.target.value)}
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          aria-label={t('filterTier')}
        >
          {TIER_OPTIONS.map((v) => (
            <option key={v} value={v}>
              {v ? v.charAt(0).toUpperCase() + v.slice(1) : t('filterAll')}
            </option>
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
            <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />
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
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.name')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.owner')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.tier')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.status')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.members')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.created')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {items.map((ws) => (
                  <tr
                    key={ws.workspaceId}
                    role="link"
                    tabIndex={0}
                    className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50"
                    onClick={() => router.push(`/admin/workspaces/${ws.workspaceId}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/admin/workspaces/${ws.workspaceId}`); } }}
                  >
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{ws.name}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-600">{ws.ownerEmail}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodyXs" as="span" className="rounded-full bg-slate-100 px-2 py-0.5 capitalize">
                        {ws.tier}
                      </Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography
                        variant="bodyXs"
                        as="span"
                        className={`rounded-full px-2 py-0.5 ${
                          ws.status === 'suspended' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                        }`}
                      >
                        {ws.status === 'suspended' ? t('suspended') : t('active')}
                      </Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-500">{ws.memberCount}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">
                        {new Date(ws.createdAt).toLocaleDateString()}
                      </Typography>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {items.map((ws) => (
              <li
                key={ws.workspaceId}
                role="link"
                tabIndex={0}
                className="cursor-pointer px-4 py-3 transition-colors hover:bg-slate-50"
                onClick={() => router.push(`/admin/workspaces/${ws.workspaceId}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/admin/workspaces/${ws.workspaceId}`); } }}
              >
                <div className="flex items-center justify-between">
                  <Typography variant="bodySm" className="font-medium">{ws.name}</Typography>
                  <div className="flex gap-1">
                    <Typography variant="bodyXs" as="span" className="rounded-full bg-slate-100 px-2 py-0.5 capitalize">
                      {ws.tier}
                    </Typography>
                    <Typography
                      variant="bodyXs"
                      as="span"
                      className={`rounded-full px-2 py-0.5 ${
                        ws.status === 'suspended' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                      }`}
                    >
                      {ws.status === 'suspended' ? t('suspended') : t('active')}
                    </Typography>
                  </div>
                </div>
                <Typography variant="bodyXs" className="mt-1 text-slate-500">{ws.ownerEmail}</Typography>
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
