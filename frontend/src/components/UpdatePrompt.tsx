'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';

/**
 * Listens for service worker updates and shows a banner prompting
 * the user to refresh when a new version is available.
 */
export default function UpdatePrompt() {
  const t = useTranslations('update');
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const handleControllerChange = () => setUpdateReady(true);

    // Detect when a new SW takes control
    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);

    // Also listen for waiting SW on existing registration
    navigator.serviceWorker.ready.then((registration) => {
      if (registration.waiting) {
        setUpdateReady(true);
        return;
      }

      const onUpdateFound = () => {
        const newWorker = registration.installing;
        if (!newWorker) return;

        const onStateChange = () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            setUpdateReady(true);
          }
        };
        newWorker.addEventListener('statechange', onStateChange);
      };

      registration.addEventListener('updatefound', onUpdateFound);
    });

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, []);

  const handleRefresh = useCallback(() => {
    window.location.reload();
  }, []);

  const handleDismiss = useCallback(() => {
    setUpdateReady(false);
  }, []);

  if (!updateReady) return null;

  return (
    <aside
      className="fixed left-4 top-4 z-50 flex items-center gap-3 rounded-xl border border-accent-200 bg-accent-50 px-4 py-3 shadow-raised md:left-auto md:right-4"
      role="status"
      aria-live="polite"
    >
      <div className="flex-1">
        <Typography variant="h5" className="text-accent-800">
          {t('title')}
        </Typography>
        <Typography variant="bodyXs" className="text-accent-700">
          {t('description')}
        </Typography>
      </div>
      <div className="flex gap-2">
        <Button size="sm" onClick={handleRefresh}>
          {t('action')}
        </Button>
        <Button variant="ghost" size="sm" onClick={handleDismiss} aria-label={t('dismiss')}>
          {t('dismiss')}
        </Button>
      </div>
    </aside>
  );
}
