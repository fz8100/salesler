'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { cn } from '@/lib/cn';
import { useDebounce } from '@/hooks/useDebounce';
import Typography from '@/components/Typography';

interface SearchResultItem {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  url: string;
}

interface SearchResultGroup {
  type: string;
  items: SearchResultItem[];
  totalHint: number;
}

interface SearchResponse {
  query: string;
  groups: SearchResultGroup[];
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const TYPE_ICONS: Record<string, string> = {
  deal: 'M3 4.5h14.25M3 9h9.75M3 13.5h5.25m5.25-.75L17.25 9m0 0L21 12.75M17.25 9v12',
  contact: 'M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z',
  email: 'M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75',
  proposal: 'M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z',
  company: 'M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21',
};

const SEE_ALL_URLS: Record<string, string> = {
  deal: '/pipeline',
  contact: '/contacts',
  email: '/inbox',
  proposal: '/proposals',
  company: '/contacts?tab=companies',
};

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const t = useTranslations('search.commandPalette');
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultGroup[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const debouncedQuery = useDebounce(query, 200);

  const flatItems = useMemo(() => results.flatMap((g) => g.items), [results]);

  useEffect(() => {
    if (!debouncedQuery) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    apiClient
      .get<SearchResponse>(`/search?q=${encodeURIComponent(debouncedQuery)}&limit=5`)
      .then((data) => {
        if (!cancelled) {
          setResults(data.groups);
          setActiveIndex(0);
        }
      })
      .catch(() => {
        if (!cancelled) setResults([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => { cancelled = true; };
  }, [debouncedQuery]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setActiveIndex(0);
      const timer = setTimeout(() => inputRef.current?.focus(), 10);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const navigate = useCallback(
    (url: string) => { onClose(); router.push(url); },
    [onClose, router],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setActiveIndex((prev) => (prev < flatItems.length - 1 ? prev + 1 : 0));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setActiveIndex((prev) => (prev > 0 ? prev - 1 : flatItems.length - 1));
          break;
        case 'Enter':
          e.preventDefault();
          if (flatItems[activeIndex]) navigate(flatItems[activeIndex].url);
          break;
        case 'Escape':
          e.preventDefault();
          onClose();
          break;
      }
    },
    [flatItems, activeIndex, navigate, onClose],
  );

  useEffect(() => {
    if (!listRef.current) return;
    const active = listRef.current.querySelector('[data-active="true"]');
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!open) return null;

  let flatIndex = -1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[15vh]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('triggerLabel')}
    >
      <div
        className="w-full max-w-xl rounded-xl bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <svg className="h-5 w-5 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('placeholder')}
            className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
            aria-label={t('placeholder')}
          />
          {isLoading && (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-accent-500" aria-hidden="true" />
          )}
          <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[400px] overflow-y-auto" role="listbox" aria-label={t('triggerLabel')}>
          {debouncedQuery && isLoading && flatItems.length === 0 && (
            <div className="px-4 py-8 text-center">
              <Typography variant="bodySm" className="text-slate-400">{t('loading')}</Typography>
            </div>
          )}
          {debouncedQuery && !isLoading && flatItems.length === 0 && (
            <div className="px-4 py-8 text-center">
              <Typography variant="bodySm" className="text-slate-500">{t('noResults')}</Typography>
            </div>
          )}
          {results.map((group) => (
            <div key={group.type} className="border-b border-slate-100 last:border-b-0">
              <div className="px-4 pb-1 pt-3">
                <Typography variant="overline">{t(`groups.${group.type}`)}</Typography>
              </div>
              {group.items.map((item) => {
                flatIndex++;
                const idx = flatIndex;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    role="option"
                    aria-selected={isActive}
                    data-active={isActive}
                    className={cn(
                      'flex w-full items-center gap-3 px-4 py-2 text-left transition-colors',
                      isActive ? 'bg-accent-50' : 'hover:bg-slate-50',
                    )}
                    onClick={() => navigate(item.url)}
                    onMouseEnter={() => setActiveIndex(idx)}
                  >
                    <svg
                      className={cn('h-4 w-4 shrink-0', isActive ? 'text-accent-600' : 'text-slate-400')}
                      fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d={TYPE_ICONS[item.type] ?? TYPE_ICONS.deal} />
                    </svg>
                    <div className="min-w-0 flex-1">
                      <Typography variant="bodySm" truncate className={cn('font-medium', isActive ? 'text-accent-700' : 'text-slate-900')}>
                        {item.title}
                      </Typography>
                      {item.subtitle && (
                        <Typography variant="bodyXs" truncate className="text-slate-500">{item.subtitle}</Typography>
                      )}
                    </div>
                  </button>
                );
              })}
              {group.totalHint > group.items.length && (
                <button
                  className="w-full px-4 py-1.5 text-left"
                  onClick={() => navigate(`${SEE_ALL_URLS[group.type] ?? '/'}?q=${encodeURIComponent(query)}`)}
                >
                  <Typography variant="bodyXs" className="font-medium text-accent-600 hover:underline">
                    {t('seeAll')}
                  </Typography>
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Footer keyboard hints */}
        {flatItems.length > 0 && (
          <div className="flex items-center gap-4 border-t border-slate-200 px-4 py-2">
            <Typography variant="bodyXs" as="span" className="flex items-center gap-1 text-slate-400">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[10px]">&uarr;</kbd>
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[10px]">&darr;</kbd>
              {t('nav.navigate')}
            </Typography>
            <Typography variant="bodyXs" as="span" className="flex items-center gap-1 text-slate-400">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px]">&crarr;</kbd>
              {t('nav.open')}
            </Typography>
            <Typography variant="bodyXs" as="span" className="flex items-center gap-1 text-slate-400">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[10px]">ESC</kbd>
              {t('nav.close')}
            </Typography>
          </div>
        )}
      </div>
    </div>
  );
}
