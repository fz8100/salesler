'use client';

import { useTranslations } from 'next-intl';
import { WifiOff } from 'lucide-react';
import Typography from '@/components/Typography';

export default function OfflinePage() {
  const t = useTranslations('offline');

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <article className="animate-fade-in-up max-w-md text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-100">
          <WifiOff className="h-8 w-8 text-neutral-400" />
        </div>
        <Typography variant="h1" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodyMd" className="mb-6 text-neutral-600">
          {t('description')}
        </Typography>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-full bg-gradient-to-r from-primary-500 to-primary-600 px-6 py-2.5 text-sm font-medium text-white transition-all duration-200 hover:from-primary-600 hover:to-primary-700 active:scale-95 shadow-sm hover:shadow-md"
        >
          {t('retry')}
        </button>
      </article>
    </main>
  );
}
