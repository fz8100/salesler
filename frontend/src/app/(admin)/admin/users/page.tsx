'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useListUsersQuery, useLazyListUsersQuery } from '@/store/api/adminApi';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import { Search, Users, CheckCircle, AlertTriangle } from 'lucide-react';

interface UserItem {
  userId: string;
  name: string;
  email: string;
  emailVerified: boolean;
  isLocked: boolean;
  isSuperAdmin: boolean;
  workspaceCount: number;
  createdAt: string;
}

export default function AdminUsersPage() {
  const t = useTranslations('admin.users');
  const te = useTranslations('admin.errors');
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [accumulatedItems, setAccumulatedItems] = useState<UserItem[]>([]);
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

  // Reset accumulated items when filter changes
  useEffect(() => {
    setCursor(undefined);
    setAccumulatedItems([]);
  }, [filter]);

  const verifiedParam =
    filter === 'verified' ? 'true' : filter === 'unverified' ? 'false' : undefined;
  const lockedParam = filter === 'locked' ? 'true' : undefined;

  const { data, isLoading: loading, isError: error } = useListUsersQuery({
    q: debouncedSearch || undefined,
    verified: verifiedParam,
    locked: lockedParam,
    limit: 50,
  });

  const [triggerLoadMore] = useLazyListUsersQuery();

  // Sync initial data into accumulated items
  useEffect(() => {
    if (data?.items) {
      setAccumulatedItems(data.items as unknown as UserItem[]);
      setCursor(data.cursor);
    }
  }, [data]);

  const handleLoadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await triggerLoadMore({
        q: debouncedSearch || undefined,
        verified: verifiedParam,
        locked: lockedParam,
        cursor,
        limit: 50,
      }).unwrap();
      setAccumulatedItems((prev) => [...prev, ...(result.items as unknown as UserItem[])]);
      setCursor(result.cursor);
    } catch {
      // Silently fail on load more
    } finally {
      setLoadingMore(false);
    }
  };

  const items = accumulatedItems;

  const statusBadge = (user: UserItem) => {
    if (user.isLocked) return <Badge variant="danger">{t('locked')}</Badge>;
    if (user.isSuperAdmin) return <Badge variant="primary">{t('superadmin')}</Badge>;
    return <Badge variant="success">{t('active')}</Badge>;
  };

  return (
    <section className="space-y-4 p-6">
      <Typography variant="h1">{t('title')}</Typography>

      <div className="flex flex-wrap gap-3">
        <Input
          placeholder={t('searchPlaceholder')}
          value={search}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
          className="w-64"
          leftIcon={<Search className="h-4 w-4" />}
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-12 min-h-[48px] rounded-lg border-2 border-neutral-300 bg-white px-3 text-sm transition-all duration-200 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
          aria-label={t('filterAll')}
        >
          <option value="">{t('filterAll')}</option>
          <option value="verified">{t('filterVerified')}</option>
          <option value="unverified">{t('filterUnverified')}</option>
          <option value="locked">{t('filterLocked')}</option>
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
          icon={<Users className="h-8 w-8" />}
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
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.email')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.status')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.verified')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.workspaces')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.created')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {items.map((user) => (
                  <tr
                    key={user.userId}
                    role="link"
                    tabIndex={0}
                    className="cursor-pointer border-b border-neutral-50 transition-all duration-200 hover:bg-neutral-50"
                    onClick={() => router.push(`/admin/users/${user.userId}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/admin/users/${user.userId}`); } }}
                  >
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{user.name}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-neutral-600">{user.email}</Typography>
                    </td>
                    <td className="px-4 py-3">{statusBadge(user)}</td>
                    <td className="px-4 py-3">
                      {user.emailVerified ? (
                        <CheckCircle className="h-4 w-4 text-green-500" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-500" />
                      )}
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-neutral-500">{user.workspaceCount}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-neutral-500">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </Typography>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="divide-y divide-neutral-100 md:hidden">
            {items.map((user) => (
              <li
                key={user.userId}
                role="link"
                tabIndex={0}
                className="cursor-pointer px-4 py-3 transition-all duration-200 hover:bg-neutral-50"
                onClick={() => router.push(`/admin/users/${user.userId}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/admin/users/${user.userId}`); } }}
              >
                <div className="flex items-center justify-between">
                  <Typography variant="bodySm" className="font-medium">{user.name}</Typography>
                  {statusBadge(user)}
                </div>
                <Typography variant="bodyXs" className="mt-1 text-neutral-500">{user.email}</Typography>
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
