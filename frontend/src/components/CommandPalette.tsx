'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useLazySearchQuery } from '@/store/api/searchApi';
import type { SearchResultGroup } from '@/store/api/searchApi';
import { cn } from '@/lib/cn';
import { useDebounce } from '@/hooks/useDebounce';
import Typography from '@/components/Typography';
import { Search, GitBranch, User, Mail, FileText, Building2 } from 'lucide-react';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const TYPE_ICON_MAP: Record<string, React.ReactNode> = {
  deal: <GitBranch className="h-4 w-4" />,
  contact: <User className="h-4 w-4" />,
  email: <Mail className="h-4 w-4" />,
  proposal: <FileText className="h-4 w-4" />,
  company: <Building2 className="h-4 w-4" />,
};

const SEE_ALL_URLS: Record<string, string> = {
  deal: '/pipeline',
  contact: '/contacts',
  email: '/inbox',
  proposal: '/proposals',
  company: '/contacts?view=companies',
};

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const t = useTranslations('search.commandPalette');
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultGroup[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const debouncedQuery = useDebounce(query, 200);

  const [triggerSearch, { isFetching }] = useLazySearchQuery();

  const flatItems = useMemo(() => results.flatMap((g) => g.items), [results]);

  useEffect(() => {
    if (!debouncedQuery) {
      setResults([]);
      return;
    }
    let cancelled = false;
    triggerSearch({ q: debouncedQuery, limit: 5 })
      .unwrap()
      .then((data) => {
        if (!cancelled) {
          setResults(data.groups);
          setActiveIndex(0);
        }
      })
      .catch(() => {
        if (!cancelled) setResults([]);
      });
    return () => { cancelled = true; };
  }, [debouncedQuery, triggerSearch]);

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
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[15vh] animate-fade-in-down"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('triggerLabel')}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-neutral-200 bg-white shadow-modal animate-scale-in"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3">
          <Search className="h-5 w-5 shrink-0 text-neutral-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('placeholder')}
            className="flex-1 bg-transparent text-sm text-neutral-900 outline-none placeholder:text-neutral-400"
            aria-label={t('placeholder')}
          />
          {isFetching && (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-neutral-300 border-t-primary-500" aria-hidden="true" />
          )}
          <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[10px] font-medium text-neutral-400">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[400px] overflow-y-auto" role="listbox" aria-label={t('triggerLabel')}>
          {debouncedQuery && isFetching && flatItems.length === 0 && (
            <div className="px-4 py-8 text-center">
              <Typography variant="bodySm" className="text-neutral-400">{t('loading')}</Typography>
            </div>
          )}
          {debouncedQuery && !isFetching && flatItems.length === 0 && (
            <div className="px-4 py-8 text-center">
              <Typography variant="bodySm" className="text-neutral-500">{t('noResults')}</Typography>
            </div>
          )}
          {results.map((group) => (
            <div key={group.type} className="border-b border-neutral-100 last:border-b-0">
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
                      'flex w-full items-center gap-3 px-4 py-2 text-left transition-colors duration-200',
                      isActive ? 'bg-primary-50' : 'hover:bg-neutral-50',
                    )}
                    onClick={() => navigate(item.url)}
                    onMouseEnter={() => setActiveIndex(idx)}
                  >
                    <span className={cn('shrink-0', isActive ? 'text-primary-600' : 'text-neutral-400')}>
                      {TYPE_ICON_MAP[item.type] ?? TYPE_ICON_MAP.deal}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Typography variant="bodySm" truncate className={cn('font-medium', isActive ? 'text-primary-700' : 'text-neutral-900')}>
                        {item.title}
                      </Typography>
                      {item.subtitle && (
                        <Typography variant="bodyXs" truncate className="text-neutral-500">{item.subtitle}</Typography>
                      )}
                    </div>
                  </button>
                );
              })}
              {group.totalHint > group.items.length && (
                <button
                  className="w-full px-4 py-1.5 text-left"
                  onClick={() => {
                    const base = SEE_ALL_URLS[group.type] ?? '/';
                    const sep = base.includes('?') ? '&' : '?';
                    navigate(`${base}${sep}q=${encodeURIComponent(query)}`);
                  }}
                >
                  <Typography variant="bodyXs" className="font-medium text-primary-600 hover:underline">
                    {t('seeAll')}
                  </Typography>
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Footer */}
        {flatItems.length > 0 && (
          <div className="flex items-center gap-4 border-t border-neutral-200 px-4 py-2">
            <Typography variant="bodyXs" as="span" className="flex items-center gap-1 text-neutral-400">
              <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1 py-0.5 text-[10px]">&uarr;</kbd>
              <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1 py-0.5 text-[10px]">&darr;</kbd>
              {t('nav.navigate')}
            </Typography>
            <Typography variant="bodyXs" as="span" className="flex items-center gap-1 text-neutral-400">
              <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[10px]">&crarr;</kbd>
              {t('nav.open')}
            </Typography>
            <Typography variant="bodyXs" as="span" className="flex items-center gap-1 text-neutral-400">
              <kbd className="rounded border border-neutral-200 bg-neutral-50 px-1 py-0.5 text-[10px]">ESC</kbd>
              {t('nav.close')}
            </Typography>
          </div>
        )}
      </div>
    </div>
  );
}
