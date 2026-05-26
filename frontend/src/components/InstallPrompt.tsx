'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPrompt() {
  const t = useTranslations('install');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!deferredPrompt) return null;

  return (
    <aside className="fixed bottom-4 right-4 z-50 rounded-lg border border-slate-200 bg-white p-4 shadow-lg">
      <Typography variant="h4">{t('title')}</Typography>
      <Typography variant="bodySm" className="mt-1 text-slate-600">
        {t('description')}
      </Typography>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={async () => {
            await deferredPrompt.prompt();
            setDeferredPrompt(null);
          }}
          className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-600"
        >
          {t('action')}
        </button>
        <button
          type="button"
          onClick={() => setDeferredPrompt(null)}
          className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100"
        >
          {t('dismiss')}
        </button>
      </div>
    </aside>
  );
}
