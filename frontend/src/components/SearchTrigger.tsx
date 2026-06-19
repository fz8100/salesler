'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { Search } from 'lucide-react';

interface SearchTriggerProps {
  onClick: () => void;
  dark?: boolean;
}

export default function SearchTrigger({ onClick, dark = false }: SearchTriggerProps) {
  const t = useTranslations('search.commandPalette');

  return (
    <button
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors duration-200',
        dark
          ? 'border-white/20 bg-white/10 text-white/70 hover:border-white/30 hover:bg-white/20'
          : 'border-slate-200 bg-slate-50 text-slate-500 hover:border-slate-300 hover:bg-white',
      )}
      aria-label={t('triggerLabel')}
    >
      <Search className="h-4 w-4 shrink-0" />
      <span className="hidden lg:inline">{t('triggerLabel')}</span>
      <kbd
        className={cn(
          'rounded border px-1.5 py-0.5 text-[10px] leading-none',
          dark
            ? 'border-white/20 bg-white/10 text-white/50'
            : 'border-slate-200 bg-white text-slate-400',
        )}
      >
        {t('shortcutHint')}
      </kbd>
    </button>
  );
}
