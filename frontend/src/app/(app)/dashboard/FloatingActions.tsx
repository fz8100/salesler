'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Typography from '@/components/Typography';

interface FloatingActionsProps {
  showVoice: boolean;
}

export default function FloatingActions({ showVoice }: FloatingActionsProps) {
  const t = useTranslations('dashboard.quickActions');
  const router = useRouter();

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
      {showVoice && (
        <button
          type="button"
          onClick={() => router.push('/voice')}
          className="flex h-12 items-center gap-2 rounded-full bg-indigo-600 px-5 text-sm font-medium text-white shadow-lg hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
          aria-label={t('voiceMemo')}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className="h-5 w-5"
            aria-hidden="true"
          >
            <path d="M7 4a3 3 0 0 1 6 0v6a3 3 0 1 1-6 0V4Z" />
            <path d="M5.5 9.643a.75.75 0 0 0-1.5 0V10c0 3.06 2.29 5.585 5.25 5.954V17.5h-1.5a.75.75 0 0 0 0 1.5h4.5a.75.75 0 0 0 0-1.5h-1.5v-1.546A6.001 6.001 0 0 0 16 10v-.357a.75.75 0 0 0-1.5 0V10a4.5 4.5 0 0 1-9 0v-.357Z" />
          </svg>
          <Typography variant="bodySm" as="span" className="text-white">{t('voiceMemo')}</Typography>
        </button>
      )}
      <button
        type="button"
        onClick={() => router.push('/deals?new=1')}
        className="flex h-12 items-center gap-2 rounded-full bg-blue-600 px-5 text-sm font-medium text-white shadow-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
        aria-label={t('newDeal')}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path d="M10.75 4.75a.75.75 0 0 0-1.5 0v4.5h-4.5a.75.75 0 0 0 0 1.5h4.5v4.5a.75.75 0 0 0 1.5 0v-4.5h4.5a.75.75 0 0 0 0-1.5h-4.5v-4.5Z" />
        </svg>
        <Typography variant="bodySm" as="span" className="text-white">{t('newDeal')}</Typography>
      </button>
    </div>
  );
}
