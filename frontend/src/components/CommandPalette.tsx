'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useLazySearchQuery } from '@/store/api/searchApi';
import type { SearchResultGroup } from '@/store/api/searchApi';
import { cn } from '@/lib/cn';
import { useDebounce } from '@/hooks/useDebounce';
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
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/30 backdrop-blur-sm pt-[15vh]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={t('triggerLabel')}
    >
      <div
        className="w-full max-w-xl rounded-xl bg-white shadow-2xl border border-slate-200 animate-scale-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Search input */}
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('placeholder')}
            className="flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
            aria-label={t('placeholder')}
          />
          {isFetching && (
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-accent-500" aria-hidden="true" />
          )}
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-80 overflow-y-auto" role="listbox" aria-label={t('triggerLabel')}>
          {debouncedQuery && isFetching && flatItems.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-slate-400">
              {t('loading')}
            </div>
          )}
          {debouncedQuery && !isFetching && flatItems.length === 0 && (
            <div className="px-4 py-8 text-center text-sm text-slate-500">
              {t('noResults')}
            </div>
          )}
          {results.map((group) => (
            <div key={group.type}>
              <div className="px-4 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {t(`groups.${group.type}`)}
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
                      'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-150',
                      isActive ? 'bg-slate-100' : 'hover:bg-slate-50',
                    )}
                    onClick={() => navigate(item.url)}
                    onMouseEnter={() => setActiveIndex(idx)}
                  >
                    <span className={cn('shrink-0', isActive ? 'text-slate-600' : 'text-slate-400')}>
                      {TYPE_ICON_MAP[item.type] ?? TYPE_ICON_MAP.deal}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className={cn('truncate text-sm font-medium', isActive ? 'text-slate-900' : 'text-slate-700')}>
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div className="truncate text-xs text-slate-500">{item.subtitle}</div>
                      )}
                    </div>
                  </button>
                );
              })}
              {group.totalHint > group.items.length && (
                <button
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left"
                  onClick={() => {
                    const base = SEE_ALL_URLS[group.type] ?? '/';
                    const sep = base.includes('?') ? '&' : '?';
                    navigate(`${base}${sep}q=${encodeURIComponent(query)}`);
                  }}
                >
                  <span className="text-xs font-medium text-accent-600 hover:underline">
                    {t('seeAll')}
                  </span>
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Footer keyboard hints */}
        <div className="flex items-center gap-4 border-t border-slate-100 px-4 py-2 text-[10px] text-slate-400">
          <span className="flex items-center gap-1">
            <kbd className="flex h-5 w-5 items-center justify-center rounded border border-slate-200 bg-slate-50 text-[10px] font-medium text-slate-400">&crarr;</kbd>
            <span>{t('nav.open')}</span>
          </span>
          <span className="flex items-center gap-1">
            <kbd className="flex h-5 w-5 items-center justify-center rounded border border-slate-200 bg-slate-50 text-[10px] font-medium text-slate-400">ESC</kbd>
            <span>{t('nav.close')}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
