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
        'flex items-center gap-2 rounded-full px-3 py-1.5 text-sm transition-colors duration-200',
        dark
          ? 'bg-white/10 text-white/70 hover:bg-white/20'
          : 'bg-slate-100 text-slate-400 hover:bg-slate-200',
      )}
      aria-label={t('triggerLabel')}
    >
      <Search className="h-4 w-4 shrink-0" />
      <span className="hidden lg:inline">{t('triggerLabel')}</span>
    </button>
  );
}
