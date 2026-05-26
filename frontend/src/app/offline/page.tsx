'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';

export default function OfflinePage() {
  const t = useTranslations('offline');

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <article className="max-w-md text-center">
        <Typography variant="h1" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodyMd" className="mb-6 text-slate-600">
          {t('description')}
        </Typography>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-lg bg-emerald-500 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-emerald-600 active:bg-emerald-700"
        >
          {t('retry')}
        </button>
      </article>
    </main>
  );
}
