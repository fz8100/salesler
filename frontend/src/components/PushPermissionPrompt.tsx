'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { isPushSupported, subscribeToPush, getPushPermissionState } from '@/lib/pushNotifications';

const STORAGE_KEY = 'salesler_push_prompt_dismissed';
const DISMISS_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * Contextual push notification permission prompt.
 * Shows after a meaningful action (deal created, proposal sent, etc.)
 * when the user hasn't granted or denied push permissions yet.
 *
 * Rendered inside AppShell; listens for a custom event to trigger display.
 * Dispatch `salesler:push-prompt` from any component after a meaningful action:
 *   window.dispatchEvent(new Event('salesler:push-prompt'));
 */
export default function PushPermissionPrompt() {
  const t = useTranslations('pushPrompt');
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isPushSupported()) return;

    const handler = async () => {
      const state = await getPushPermissionState();
      if (state !== 'default') return;

      const dismissedAt = localStorage.getItem(STORAGE_KEY);
      if (dismissedAt) {
        const elapsed = Date.now() - Number(dismissedAt);
        if (elapsed < DISMISS_COOLDOWN_MS) return;
      }

      setVisible(true);
    };

    window.addEventListener('salesler:push-prompt', handler);
    return () => window.removeEventListener('salesler:push-prompt', handler);
  }, []);

  const handleEnable = useCallback(async () => {
    await subscribeToPush();
    setVisible(false);
  }, []);

  const handleDismiss = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    setVisible(false);
  }, []);

  if (!visible) return null;

  return (
    <aside
      className="fixed bottom-20 left-4 z-50 w-80 rounded-xl border border-slate-200 bg-white p-4 shadow-overlay md:bottom-4"
      role="complementary"
      aria-label={t('title')}
    >
      <Typography variant="h4">{t('title')}</Typography>
      <Typography variant="bodySm" className="mt-1 text-slate-600">
        {t('description')}
      </Typography>
      <div className="mt-3 flex gap-2">
        <Button size="sm" onClick={handleEnable}>
          {t('action')}
        </Button>
        <Button variant="secondary" size="sm" onClick={handleDismiss}>
          {t('dismiss')}
        </Button>
      </div>
    </aside>
  );
}
