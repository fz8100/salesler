'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';
import { Mic, Plus } from 'lucide-react';

interface FloatingActionsProps {
  showVoice: boolean;
}

export default function FloatingActions({ showVoice }: FloatingActionsProps) {
  const t = useTranslations('dashboard.quickActions');
  const router = useRouter();

  // Portal to document.body so `position: fixed` isn't broken by
  // ancestor transforms (e.g. the animate-fade-in-up wrapper in AppShell).
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  const content = (
    <div className="fixed bottom-20 right-6 z-50 flex flex-col items-end gap-3 md:bottom-8 md:right-8">
      {showVoice && (
        <button
          type="button"
          onClick={() => router.push('/voice')}
          className="flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 to-indigo-600 px-5 text-sm font-medium text-white shadow-lg hover:shadow-xl active:scale-95 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:outline-none"
          aria-label={t('voiceMemo')}
        >
          <Mic className="h-5 w-5" />
          <Typography variant="bodySm" as="span" className="text-white">{t('voiceMemo')}</Typography>
        </button>
      )}
      <button
        type="button"
        onClick={() => router.push('/deals?new=1')}
        className="flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-accent-500 to-accent-600 px-5 text-sm font-medium text-white shadow-lg hover:shadow-xl active:scale-95 transition-all duration-200 focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2 focus-visible:outline-none"
        aria-label={t('newDeal')}
      >
        <Plus className="h-5 w-5" />
        <Typography variant="bodySm" as="span" className="text-white">{t('newDeal')}</Typography>
      </button>
    </div>
  );

  if (!mounted) return null;
  return createPortal(content, document.body);
}
