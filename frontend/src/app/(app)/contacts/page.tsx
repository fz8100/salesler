'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import ContactList from './ContactList';
import CompanyList from './CompanyList';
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

      {/* People view */}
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
        <ContactList
          contacts={contacts}
          cursor={cursor}
          loadingMore={loadingMore}
          onLoadMore={handleLoadMore}
          columns={{
            name: t('columns.name'),
            email: t('columns.email'),
            company: t('columns.company'),
            phone: t('columns.phone'),
            tags: t('columns.tags'),
            added: t('columns.added'),
          }}
          loadMoreLabel={t('loadMore')}
        />
      )}

      {/* Companies view */}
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
        <CompanyList
          companies={companies}
          cursor={cursor}
          loadingMore={loadingMore}
          onLoadMore={handleLoadMore}
          columns={{
            name: t('columns.name'),
            domain: t('columns.domain'),
            industry: t('columns.industry'),
            people: t('columns.people'),
            tags: t('columns.tags'),
            added: t('columns.added'),
          }}
          loadMoreLabel={t('loadMore')}
        />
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
