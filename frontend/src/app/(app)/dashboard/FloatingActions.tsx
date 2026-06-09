'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Mic, Plus } from 'lucide-react';

interface QuickActionsProps {
  showVoice: boolean;
}

export default function QuickActions({ showVoice }: QuickActionsProps) {
  const t = useTranslations('dashboard.quickActions');
  const router = useRouter();

  return (
    <div className="flex items-center gap-2">
      {showVoice && (
        <button
          type="button"
          onClick={() => router.push('/voice')}
          className="flex h-9 items-center gap-1.5 rounded-lg bg-indigo-50 px-3 text-sm font-medium text-indigo-700 transition-colors duration-200 hover:bg-indigo-100 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none"
        >
          <Mic className="h-4 w-4" />
          {t('voiceMemo')}
        </button>
      )}
      <button
        type="button"
        onClick={() => router.push('/deals?new=1')}
        className="flex h-9 items-center gap-1.5 rounded-lg bg-accent-50 px-3 text-sm font-medium text-accent-700 transition-colors duration-200 hover:bg-accent-100 focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <Plus className="h-4 w-4" />
        {t('newDeal')}
      </button>
    </div>
  );
}
