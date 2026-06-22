'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Mic, Plus, Zap } from 'lucide-react';

interface QuickActionsProps {
  showVoice: boolean;
}

export default function QuickActions({ showVoice }: QuickActionsProps) {
  const t = useTranslations('dashboard.quickActions');
  const router = useRouter();

  return (
    <div className="rounded-[24px] bg-white p-4 shadow-card">
      <div className="mb-3 flex items-center gap-1.5">
        <Zap className="h-3.5 w-3.5 text-neutral-400" />
        <span className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
          {t('title')}
        </span>
      </div>
      <div className="flex gap-2">
        {showVoice && (
          <button
            type="button"
            onClick={() => router.push('/voice')}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700 transition-all duration-200 hover:bg-indigo-100 hover:scale-[1.02] active:scale-[0.98]"
          >
            <Mic className="h-4 w-4" />
            {t('voiceMemo')}
          </button>
        )}
        <button
          type="button"
          onClick={() => router.push('/deals?new=1')}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-primary-50 px-3 py-2 text-sm font-medium text-primary-700 transition-all duration-200 hover:bg-primary-100 hover:scale-[1.02] active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" />
          {t('newDeal')}
        </button>
      </div>
    </div>
  );
}
