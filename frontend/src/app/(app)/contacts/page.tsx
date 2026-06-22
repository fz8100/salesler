'use client';

import { useState, useRef, useMemo, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Search, Users, Building2, UserPlus, Filter, X, Trash2, Download } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import {
  useListContactsQuery,
  useLazyListContactsQuery,
  useListCompaniesQuery,
  useLazyListCompaniesQuery,
  useBulkDeleteContactsMutation,
  useExportContactsMutation,
} from '@/store/api/contactsApi';
import { useAppDispatch } from '@/store/hooks';
import { contactsApi } from '@/store/api/contactsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import Tabs from '@/components/Tabs';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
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
  const tCommon = useTranslations('common');
  useSetPageHeader({ title: t('title') });
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  const view = (searchParams.get('view') as View) || 'people';
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [accumulatedContacts, setAccumulatedContacts] = useState<Contact[]>([]);
  const [accumulatedCompanies, setAccumulatedCompanies] = useState<Company[]>([]);
  const [contactCursor, setContactCursor] = useState<string | undefined>();
  const [companyCursor, setCompanyCursor] = useState<string | undefined>();
  const [loadingMore, setLoadingMore] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [showTagDropdown, setShowTagDropdown] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  const isPeople = view === 'people';

  // Initial/search load queries
  const {
    data: contactsData,
    isLoading: contactsLoading,
  } = useListContactsQuery(
    { q: debouncedSearch || undefined, limit: 50 },
    { skip: !isPeople },
  );

  const {
    data: companiesData,
    isLoading: companiesLoading,
  } = useListCompaniesQuery(
    { q: debouncedSearch || undefined, limit: 50 },
    { skip: isPeople },
  );

  // Lazy queries for "load more"
  const [triggerMoreContacts] = useLazyListContactsQuery();
  const [triggerMoreCompanies] = useLazyListCompaniesQuery();
  const [bulkDeleteContacts] = useBulkDeleteContactsMutation();
  const [exportContacts, { isLoading: exporting }] = useExportContactsMutation();

  const loading = isPeople ? contactsLoading : companiesLoading;

  // Use RTK Query data for initial load, accumulated for load-more pages
  const contacts: Contact[] =
    accumulatedContacts.length > 0
      ? accumulatedContacts
      : ((contactsData?.contacts as Contact[] | undefined) ?? []);

  const companies: Company[] =
    accumulatedCompanies.length > 0
      ? accumulatedCompanies
      : ((companiesData?.companies as Company[] | undefined) ?? []);

  // Collect all unique tags for filter dropdown
  const allTags = useMemo(() => {
    const items = isPeople ? contacts : companies;
    const tagSet = new Set<string>();
    items.forEach((item) => item.tags?.forEach((tag) => tagSet.add(tag)));
    return Array.from(tagSet).sort();
  }, [contacts, companies, isPeople]);

  // Apply tag filter
  const filteredContacts = tagFilter
    ? contacts.filter((c) => c.tags?.includes(tagFilter))
    : contacts;
  const filteredCompanies = tagFilter
    ? companies.filter((c) => c.tags?.includes(tagFilter))
    : companies;

  // Reset accumulated when query data changes (new search)
  const prevDebouncedSearchRef = useRef(debouncedSearch);
  const prevViewRef = useRef(view);
  if (prevDebouncedSearchRef.current !== debouncedSearch || prevViewRef.current !== view) {
    prevDebouncedSearchRef.current = debouncedSearch;
    prevViewRef.current = view;
    if (accumulatedContacts.length > 0) setAccumulatedContacts([]);
    if (accumulatedCompanies.length > 0) setAccumulatedCompanies([]);
    if (contactCursor !== undefined) setContactCursor(undefined);
    if (companyCursor !== undefined) setCompanyCursor(undefined);
  }

  // Cursor comes from RTK data on first page, from accumulated state on subsequent pages
  const activeCursor = isPeople
    ? (accumulatedContacts.length > 0 ? contactCursor : contactsData?.cursor)
    : (accumulatedCompanies.length > 0 ? companyCursor : companiesData?.cursor);

  const setView = (v: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (v === 'people') {
      params.delete('view');
    } else {
      params.set('view', v);
    }
    router.replace(`/contacts?${params.toString()}`);
    setSearch('');
    setDebouncedSearch('');
    setAccumulatedContacts([]);
    setAccumulatedCompanies([]);
    setContactCursor(undefined);
    setCompanyCursor(undefined);
    setTagFilter(null);
    setSelectedIds(new Set());
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
      setAccumulatedContacts([]);
      setAccumulatedCompanies([]);
      setContactCursor(undefined);
      setCompanyCursor(undefined);
    }, 250);
  };

  const handleLoadMore = async () => {
    if (!activeCursor) return;
    setLoadingMore(true);
    try {
      if (isPeople) {
        const result = await triggerMoreContacts({
          q: debouncedSearch || undefined,
          limit: 50,
          cursor: activeCursor,
        }).unwrap();
        const base = accumulatedContacts.length > 0 ? accumulatedContacts : ((contactsData?.contacts as Contact[] | undefined) ?? []);
        setAccumulatedContacts([...base, ...(result.contacts as Contact[])]);
        setContactCursor(result.cursor);
      } else {
        const result = await triggerMoreCompanies({
          q: debouncedSearch || undefined,
          limit: 50,
          cursor: activeCursor,
        }).unwrap();
        const base = accumulatedCompanies.length > 0 ? accumulatedCompanies : ((companiesData?.companies as Company[] | undefined) ?? []);
        setAccumulatedCompanies([...base, ...(result.companies as Company[])]);
        setCompanyCursor(result.cursor);
      }
    } catch {
      // silently handle
    } finally {
      setLoadingMore(false);
    }
  };

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleAll = useCallback(() => {
    const items = isPeople ? filteredContacts : filteredCompanies;
    setSelectedIds((prev) => {
      if (prev.size === items.length) return new Set();
      return new Set(items.map((i) => ('contactId' in i ? i.contactId : i.companyId)));
    });
  }, [isPeople, filteredContacts, filteredCompanies]);

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setBulkDeleting(true);
    try {
      await bulkDeleteContacts(Array.from(selectedIds)).unwrap();
      setSelectedIds(new Set());
      dispatch(contactsApi.util.invalidateTags(['Contacts', 'Companies']));
    } catch {
      // silently handle
    } finally {
      setBulkDeleting(false);
    }
  };

  const handleExport = async () => {
    try {
      const url = await exportContacts().unwrap();
      const a = document.createElement('a');
      a.href = url;
      a.download = 'contacts.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // silently handle
    }
  };

  const viewTabs = [
    { label: t('views.people'), value: 'people', icon: <Users className="h-4 w-4" /> },
    { label: t('views.companies'), value: 'companies', icon: <Building2 className="h-4 w-4" /> },
  ];

  return (
    <section className="p-6">
      {/* Actions */}
      <div className="mb-6 flex items-center justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          iconLeft={<Download className="h-4 w-4" />}
          loading={exporting}
          onClick={handleExport}
        >
          {tCommon('export')}
        </Button>
        <Button
          size="sm"
          iconLeft={<UserPlus className="h-4 w-4" />}
          onClick={() => setShowModal(true)}
        >
          {t('newContact')}
        </Button>
      </div>

      {/* View toggle + Search */}
      <div className="mb-4 p-2 flex flex-col gap-3 bg-white sm:flex-row sm:items-center rounded-xl">
        <Tabs
          tabs={viewTabs}
          value={view}
          onChange={setView}
          variant="pills"
        />
        <div className="flex-1 sm:max-w-xs">
          <Input
            placeholder={isPeople ? t('searchPlaceholder') : t('searchCompaniesPlaceholder')}
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            onClear={search ? () => handleSearchChange('') : undefined}
          />
        </div>
        {/* Tag filter */}
        <div className="relative">
          <Button
            variant={tagFilter ? 'primary' : 'secondary'}
            size="sm"
            iconLeft={<Filter className="h-3.5 w-3.5" />}
            onClick={() => setShowTagDropdown((prev) => !prev)}
          >
            {tagFilter || t('filterByTag')}
          </Button>
          {tagFilter && (
            <button
              type="button"
              className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-neutral-600 text-white transition-colors hover:bg-neutral-800"
              onClick={(e) => { e.stopPropagation(); setTagFilter(null); }}
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
          {showTagDropdown && (
            <div className="absolute right-0 top-full z-20 mt-1 max-h-48 w-48 overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-lg">
              {allTags.length === 0 ? (
                <p className="px-3 py-2 text-xs text-neutral-400">{t('noTagsAvailable')}</p>
              ) : (
                allTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={cn(
                      'flex w-full items-center px-3 py-1.5 text-left text-sm transition-colors hover:bg-neutral-50',
                      tagFilter === tag && 'bg-primary-50 text-primary-700 font-medium',
                    )}
                    onClick={() => { setTagFilter(tag === tagFilter ? null : tag); setShowTagDropdown(false); }}
                  >
                    {tag}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Loading skeleton */}
      {loading && (
        <Card padding="none" className="overflow-hidden rounded-xl">
          <div className="space-y-0">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex gap-4 border-b border-neutral-50 px-4 py-3">
                <div className="h-8 w-8 animate-shimmer rounded-full" />
                <div className="h-5 w-32 animate-shimmer rounded" />
                <div className="h-5 w-24 animate-shimmer rounded" />
                <div className="h-5 w-40 animate-shimmer rounded" />
                <div className="h-5 w-20 animate-shimmer rounded" />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Bulk action bar */}
      {selectedIds.size > 0 && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-primary-200 bg-primary-50 p-3">
          <Typography variant="bodySm" className="font-medium text-primary-700">
            {tCommon('selected', { count: selectedIds.size })}
          </Typography>
          <div className="ml-auto flex gap-2">
            <Button
              variant="danger"
              size="sm"
              iconLeft={<Trash2 className="h-3.5 w-3.5" />}
              loading={bulkDeleting}
              onClick={handleBulkDelete}
            >
              {tCommon('delete')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setSelectedIds(new Set())}
            >
              {tCommon('cancel')}
            </Button>
          </div>
        </div>
      )}

      {/* People view */}
      {!loading && isPeople && filteredContacts.length === 0 && (
        <EmptyState
          icon={<Users className="h-8 w-8" />}
          title={search ? t('noResults') : t('emptyState.title')}
          description={search ? undefined : t('emptyState.description')}
          action={
            !search
              ? { label: t('newContact'), onClick: () => setShowModal(true) }
              : undefined
          }
        />
      )}

      {!loading && isPeople && filteredContacts.length > 0 && (
        <ContactList
          contacts={filteredContacts}
          cursor={activeCursor}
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
          selectedIds={selectedIds}
          onToggleSelect={handleToggleSelect}
          onToggleAll={handleToggleAll}
        />
      )}

      {/* Companies view */}
      {!loading && !isPeople && filteredCompanies.length === 0 && (
        <EmptyState
          icon={<Building2 className="h-8 w-8" />}
          title={search ? t('noCompanyResults') : t('emptyState.companiesTitle')}
          description={search ? undefined : t('emptyState.companiesDescription')}
          action={
            !search
              ? { label: t('newContact'), onClick: () => setShowModal(true) }
              : undefined
          }
        />
      )}

      {!loading && !isPeople && filteredCompanies.length > 0 && (
        <CompanyList
          companies={filteredCompanies}
          cursor={activeCursor}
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
          emptyTitle={t('emptyState.companiesTitle')}
          emptyDescription={t('emptyState.companiesDescription')}
        />
      )}

      {/* New Contact / Company Modal */}
      {showModal && (
        <NewContactModal
          defaultType={isPeople ? 'person' : 'company'}
          onClose={() => setShowModal(false)}
          onSuccess={() => {
            setShowModal(false);
            dispatch(contactsApi.util.invalidateTags(['Contacts', 'Companies']));
          }}
        />
      )}
    </section>
  );
}
