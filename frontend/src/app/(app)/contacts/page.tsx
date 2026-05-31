'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import NewContactModal from './NewContactModal';

interface Contact {
  contactId: string;
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  phone?: string;
  companyName?: string;
  tags: string[];
  createdAt: string;
}

interface Company {
  companyId: string;
  name: string;
  domain?: string;
  website?: string;
  industry?: string;
  peopleCount: number;
  tags: string[];
  createdAt: string;
}

type View = 'people' | 'companies';

export default function ContactsPage() {
  const t = useTranslations('contacts');
  const router = useRouter();
  const searchParams = useSearchParams();

  const view = (searchParams.get('view') as View) || 'people';
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  const setView = (v: View) => {
    const params = new URLSearchParams(searchParams.toString());
    if (v === 'people') {
      params.delete('view');
    } else {
      params.set('view', v);
    }
    router.replace(`/contacts?${params.toString()}`);
    setSearch('');
    setCursor(undefined);
  };

  const loadContacts = useCallback(
    async (searchQuery: string, append = false, nextCursor?: string) => {
      if (!append) setLoading(true);
      else setLoadingMore(true);

      try {
        const params = new URLSearchParams();
        if (searchQuery) params.set('q', searchQuery);
        if (nextCursor) params.set('cursor', nextCursor);
        params.set('limit', '50');

        if (view === 'people') {
          const res = await apiClient.get<{ contacts: Contact[]; cursor?: string }>(
            `/contacts?${params.toString()}`,
          );
          if (append) {
            setContacts((prev) => [...prev, ...res.contacts]);
          } else {
            setContacts(res.contacts);
          }
          setCursor(res.cursor);
        } else {
          const res = await apiClient.get<{ companies: Company[]; cursor?: string }>(
            `/companies?${params.toString()}`,
          );
          if (append) {
            setCompanies((prev) => [...prev, ...res.companies]);
          } else {
            setCompanies(res.companies);
          }
          setCursor(res.cursor);
        }
      } catch {
        // silently handle — empty state will show
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [view],
  );

  useEffect(() => {
    loadContacts('');
  }, [loadContacts]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadContacts(value);
    }, 250);
  };

  const handleLoadMore = () => {
    if (cursor) loadContacts(search, true, cursor);
  };

  const isPeople = view === 'people';

  return (
    <section className="p-6">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Typography variant="h1">{t('title')}</Typography>
        <Button size="sm" onClick={() => setShowModal(true)}>
          {t('newContact')}
        </Button>
      </div>

      {/* View toggle + Search */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          <button
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              isPeople
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
            onClick={() => setView('people')}
          >
            {t('views.people')}
          </button>
          <button
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              !isPeople
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-700'
            }`}
            onClick={() => setView('companies')}
          >
            {t('views.companies')}
          </button>
        </div>
        <div className="flex-1 sm:max-w-xs">
          <Input
            placeholder={isPeople ? t('searchPlaceholder') : t('searchCompaniesPlaceholder')}
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <Card className="overflow-hidden">
          <div className="space-y-0">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex gap-4 border-b border-slate-50 px-4 py-3">
                <div className="h-5 w-32 animate-pulse rounded bg-slate-100" />
                <div className="h-5 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-5 w-40 animate-pulse rounded bg-slate-100" />
                <div className="h-5 w-20 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* People table */}
      {!loading && isPeople && contacts.length === 0 && (
        <Card className="p-12 text-center">
          <Typography variant="h3" className="text-slate-400">
            {search ? t('noResults') : t('emptyState.title')}
          </Typography>
          <Typography variant="bodySm" className="mt-2 text-slate-400">
            {search ? '' : t('emptyState.description')}
          </Typography>
          {!search && (
            <Button size="sm" className="mt-4" onClick={() => setShowModal(true)}>
              {t('newContact')}
            </Button>
          )}
        </Card>
      )}

      {!loading && isPeople && contacts.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.name')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.email')}</Typography></th>
                  <th className="hidden px-4 py-3 md:table-cell"><Typography variant="label">{t('columns.company')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.phone')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.tags')}</Typography></th>
                  <th className="hidden px-4 py-3 xl:table-cell"><Typography variant="label">{t('columns.added')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((contact) => (
                  <tr
                    key={contact.contactId}
                    className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50"
                    onClick={() => router.push(`/contacts/${contact.contactId}`)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-100 text-xs font-medium text-accent-700">
                          {(contact.firstName?.[0] ?? '').toUpperCase()}
                          {(contact.lastName?.[0] ?? '').toUpperCase()}
                        </div>
                        <Typography variant="bodySm" as="span" className="font-medium">{contact.displayName}</Typography>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-600">{contact.email}</Typography></td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      <Typography variant="bodySm" className="text-slate-600">{contact.companyName || '-'}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">{contact.phone || '-'}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {contact.tags.slice(0, 3).map((tag) => (
                          <Typography
                            key={tag}
                            variant="bodyXs"
                            as="span"
                            className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-slate-600"
                          >
                            {tag}
                          </Typography>
                        ))}
                        {contact.tags.length > 3 && (
                          <Typography variant="bodyXs" as="span" className="text-slate-400">
                            +{contact.tags.length - 3}
                          </Typography>
                        )}
                      </div>
                    </td>
                    <td className="hidden px-4 py-3 xl:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">{new Date(contact.createdAt).toLocaleDateString()}</Typography>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cursor && (
            <div className="border-t border-slate-100 p-3 text-center">
              <Button variant="ghost" size="sm" loading={loadingMore} onClick={handleLoadMore}>
                {t('loadMore')}
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Companies table */}
      {!loading && !isPeople && companies.length === 0 && (
        <Card className="p-12 text-center">
          <Typography variant="h3" className="text-slate-400">
            {search ? t('noCompanyResults') : t('emptyState.companiesTitle')}
          </Typography>
          <Typography variant="bodySm" className="mt-2 text-slate-400">
            {search ? '' : t('emptyState.companiesDescription')}
          </Typography>
          {!search && (
            <Button size="sm" className="mt-4" onClick={() => setShowModal(true)}>
              {t('newContact')}
            </Button>
          )}
        </Card>
      )}

      {!loading && !isPeople && companies.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.name')}</Typography></th>
                  <th className="px-4 py-3"><Typography variant="label">{t('columns.domain')}</Typography></th>
                  <th className="hidden px-4 py-3 md:table-cell"><Typography variant="label">{t('columns.industry')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.people')}</Typography></th>
                  <th className="hidden px-4 py-3 lg:table-cell"><Typography variant="label">{t('columns.tags')}</Typography></th>
                  <th className="hidden px-4 py-3 xl:table-cell"><Typography variant="label">{t('columns.added')}</Typography></th>
                </tr>
              </thead>
              <tbody>
                {companies.map((company) => (
                  <tr
                    key={company.companyId}
                    className="cursor-pointer border-b border-slate-50 transition-colors hover:bg-slate-50"
                    onClick={() => router.push(`/contacts/${company.companyId}`)}
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-medium text-blue-700">
                          {(company.name[0] ?? '').toUpperCase()}
                        </div>
                        <Typography variant="bodySm" as="span" className="font-medium">{company.name}</Typography>
                      </div>
                    </td>
                    <td className="px-4 py-3"><Typography variant="bodySm" className="text-slate-600">{company.domain || '-'}</Typography></td>
                    <td className="hidden px-4 py-3 md:table-cell">
                      <Typography variant="bodySm" className="text-slate-600">{company.industry || '-'}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">{company.peopleCount}</Typography>
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {company.tags.slice(0, 3).map((tag) => (
                          <Typography
                            key={tag}
                            variant="bodyXs"
                            as="span"
                            className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-slate-600"
                          >
                            {tag}
                          </Typography>
                        ))}
                      </div>
                    </td>
                    <td className="hidden px-4 py-3 xl:table-cell">
                      <Typography variant="bodySm" className="text-slate-500">{new Date(company.createdAt).toLocaleDateString()}</Typography>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {cursor && (
            <div className="border-t border-slate-100 p-3 text-center">
              <Button variant="ghost" size="sm" loading={loadingMore} onClick={handleLoadMore}>
                {t('loadMore')}
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* New Contact / Company Modal */}
      {showModal && (
        <NewContactModal
          defaultType={isPeople ? 'person' : 'company'}
          onClose={() => setShowModal(false)}
          onSuccess={() => {
            setShowModal(false);
            loadContacts(search);
          }}
        />
      )}
    </section>
  );
}
