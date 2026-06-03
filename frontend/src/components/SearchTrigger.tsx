'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import { Search } from 'lucide-react';

interface SearchTriggerProps {
  onClick: () => void;
}

export default function SearchTrigger({ onClick }: SearchTriggerProps) {
  const t = useTranslations('search.commandPalette');

  return (
    <button
      onClick={onClick}
      className="flex min-h-11 items-center gap-2 rounded-lg border-2 border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-600 transition-all duration-200 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-700 motion-reduce:transition-none"
      aria-label={t('triggerLabel')}
    >
      <Search className="h-4 w-4" />
      <Typography variant="bodySm" as="span" className="hidden text-slate-400 lg:inline">
        {t('triggerLabel')}
      </Typography>
      <kbd className="hidden rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400 lg:inline-block">
        {t('shortcutHint')}
      </kbd>
    </button>
  );
}
