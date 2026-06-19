'use client';

import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';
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
        'flex min-h-11 items-center gap-2 rounded-lg px-3 py-1.5 transition-all duration-200 motion-reduce:transition-none',
        dark
          ? 'border border-white/20 bg-white/10 text-white/90 hover:bg-white/20'
          : 'border-2 border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-700',
      )}
      aria-label={t('triggerLabel')}
    >
      <Search className="h-4 w-4" />
      <Typography variant="bodySm" as="span" className={cn('hidden lg:inline', dark ? 'text-white/60' : 'text-slate-400')}>
        {t('triggerLabel')}
      </Typography>
      <kbd className={cn(
        'hidden rounded px-1.5 py-0.5 text-[10px] font-medium lg:inline-block',
        dark
          ? 'border border-white/20 bg-white/10 text-white/50'
          : 'border border-slate-200 bg-white text-slate-400',
      )}>
        {t('shortcutHint')}
      </kbd>
    </button>
  );
}
