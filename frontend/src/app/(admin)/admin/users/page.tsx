'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';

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

interface ListResponse {
  items: UserItem[];
  cursor?: string;
}

export default function AdminUsersPage() {
  const t = useTranslations('admin.users');
  const te = useTranslations('admin.errors');
  const router = useRouter();

  const [items, setItems] = useState<UserItem[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');

  const loadData = useCallback(async (append = false, c?: string) => {
    if (!append) setLoading(true);
    else setLoadingMore(true);
    setError(false);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (search) params.set('q', search);
      if (filter === 'verified') params.set('verified', 'true');
      if (filter === 'unverified') params.set('verified', 'false');
      if (filter === 'locked') params.set('locked', 'true');
      if (c) params.set('cursor', c);
      const res = await apiClient.get<ListResponse>(`/admin/users?${params}`);
      setItems(append ? (prev) => [...prev, ...res.items] : res.items);
      setCursor(res.cursor);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [search, filter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const statusBadge = (user: UserItem) => {
    if (user.isLocked) return <Badge color="red">{t('locked')}</Badge>;
    if (user.isSuperAdmin) return <Badge color="purple">{t('superadmin')}</Badge>;
    return <Badge color="green">{t('active')}</Badge>;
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
        />
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          aria-label={t('filterAll')}
        >
          <option value="">{t('filterAll')}</option>
          <option value="verified">{t('filterVerified')}</option>
          <option value="unverified">{t('filterUnverified')}</option>
          <option value="locked">{t('filterLocked')}</option>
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
                    className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50"
                    onClick={() => router.push(`/admin/users/${user.userId}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/admin/users/${user.userId}`); } }}
                  >
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="font-medium">{user.name}</Typography>
                    </td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-600">{user.email}</Typography>
                    </td>
                    <td className="px-4 py-3">{statusBadge(user)}</td>
                    <td className="px-4 py-3">
                      <Typography variant="bodySm" className="text-slate-500">
                        {user.emailVerified ? t('yes') : t('no')}
                      </Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">{user.workspaceCount}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </Typography>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {items.map((user) => (
              <li
                key={user.userId}
                role="link"
                tabIndex={0}
                className="cursor-pointer px-4 py-3 transition-colors hover:bg-slate-50"
                onClick={() => router.push(`/admin/users/${user.userId}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); router.push(`/admin/users/${user.userId}`); } }}
              >
                <div className="flex items-center justify-between">
                  <Typography variant="bodySm" className="font-medium">{user.name}</Typography>
                  {statusBadge(user)}
                </div>
                <Typography variant="bodyXs" className="mt-1 text-slate-500">{user.email}</Typography>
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

function Badge({ color, children }: { color: 'green' | 'red' | 'purple'; children: React.ReactNode }) {
  const cls = {
    green: 'bg-green-100 text-green-700',
    red: 'bg-red-100 text-red-700',
    purple: 'bg-purple-100 text-purple-700',
  }[color];

  return (
    <Typography variant="bodyXs" as="span" className={`rounded-full px-2 py-0.5 ${cls}`}>
      {children}
    </Typography>
  );
}
