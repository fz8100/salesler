'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useListWorkspacesQuery, useLazyListWorkspacesQuery } from '@/store/api/adminApi';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import { Search, Building2 } from 'lucide-react';

interface WorkspaceItem {
  workspaceId: string;
  name: string;
  ownerEmail: string;
  tier: string;
  status: 'active' | 'suspended';
  memberCount: number;
  createdAt: string;
}

const TIER_OPTIONS = ['', 'free', 'solo', 'team'] as const;

export default function AdminWorkspacesPage() {
  const t = useTranslations('admin.workspaces');
  const te = useTranslations('admin.errors');
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [tier, setTier] = useState('');
  const [accumulatedItems, setAccumulatedItems] = useState<WorkspaceItem[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loadingMore, setLoadingMore] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setCursor(undefined);
      setAccumulatedItems([]);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset accumulated items when tier changes
  useEffect(() => {
    setCursor(undefined);
    setAccumulatedItems([]);
  }, [tier]);

  const { data, isLoading: loading, isError: error } = useListWorkspacesQuery({
    q: debouncedSearch || undefined,
    tier: tier || undefined,
    limit: 50,
  });

  const [triggerLoadMore] = useLazyListWorkspacesQuery();

  // Sync initial data into accumulated items
  useEffect(() => {
    if (data?.items) {
      setAccumulatedItems(data.items as unknown as WorkspaceItem[]);
      setCursor(data.cursor);
    }
  }, [data]);

  const handleLoadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await triggerLoadMore({
        q: debouncedSearch || undefined,
        tier: tier || undefined,
        cursor,
        limit: 50,
      }).unwrap();
      setAccumulatedItems((prev) => [...prev, ...(result.items as unknown as WorkspaceItem[])]);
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

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <Input
          placeholder={t('searchPlaceholder')}
          value={search}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
          className="w-64"
          leftIcon={<Search className="h-4 w-4" />}
        />
        <select
          value={tier}
          onChange={(e) => setTier(e.target.value)}
          className="h-12 min-h-[48px] rounded-lg border-2 border-neutral-300 bg-white px-3 text-sm transition-all duration-200 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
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
        <Card className="rounded-xl border-2 border-red-200 p-6 text-center">
          <Typography variant="bodyMd" className="text-red-500" role="alert">{te('loadFailed')}</Typography>
        </Card>
      )}

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-12 animate-shimmer rounded-xl bg-neutral-100" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-8 w-8" />}
          title={t('empty')}
        />
      ) : (
        <Card className="overflow-hidden rounded-xl">
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-neutral-100 bg-neutral-50">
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
                    className="cursor-pointer border-b border-neutral-50 transition-all duration-200 hover:bg-neutral-50"
                    onClick={() => router.push(`/admin/workspaces/${ws.workspaceId}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/admin/workspaces/${ws.workspaceId}`); } }}
                  >
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{ws.name}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-neutral-600">{ws.ownerEmail}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="info" size="sm">{ws.tier}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {ws.status === 'suspended' ? (
                        <Badge variant="danger">{t('suspended')}</Badge>
                      ) : (
                        <Badge variant="success">{t('active')}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-neutral-500">{ws.memberCount}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-neutral-500">
                        {new Date(ws.createdAt).toLocaleDateString()}
                      </Typography>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="divide-y divide-neutral-100 md:hidden">
            {items.map((ws) => (
              <li
                key={ws.workspaceId}
                role="link"
                tabIndex={0}
                className="cursor-pointer px-4 py-3 transition-all duration-200 hover:bg-neutral-50"
                onClick={() => router.push(`/admin/workspaces/${ws.workspaceId}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/admin/workspaces/${ws.workspaceId}`); } }}
              >
                <div className="flex items-center justify-between">
                  <Typography variant="bodySm" className="font-medium">{ws.name}</Typography>
                  <div className="flex gap-1">
                    <Badge variant="info" size="sm">{ws.tier}</Badge>
                    {ws.status === 'suspended' ? (
                      <Badge variant="danger" size="sm">{t('suspended')}</Badge>
                    ) : (
                      <Badge variant="success" size="sm">{t('active')}</Badge>
                    )}
                  </div>
                </div>
                <Typography variant="bodyXs" className="mt-1 text-neutral-500">{ws.ownerEmail}</Typography>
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
