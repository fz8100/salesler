'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import { isPushSupported, getBrowserPushSubscription, getPushPermissionState } from '@/lib/pushNotifications';
import { useSubscribePushMutation } from '@/store/api/notificationsApi';

const STORAGE_KEY = 'salesler_push_prompt_dismissed';
const DISMISS_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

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

  const [subscribePush] = useSubscribePushMutation();

  const handleEnable = useCallback(async () => {
    const payload = await getBrowserPushSubscription();
    if (payload) {
      await subscribePush(payload).unwrap();
    }
    setVisible(false);
  }, [subscribePush]);

  const handleDismiss = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
    setVisible(false);
  }, []);

  if (!visible) return null;

  return (
    <aside
      className="fixed bottom-20 left-4 z-50 w-80 animate-fade-in-up md:bottom-4"
      role="complementary"
      aria-label={t('title')}
    >
      <Card variant="glass" padding="md" className="shadow-overlay">
        <Typography variant="h4">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-600">
          {t('description')}
        </Typography>
        <div className="mt-3 flex gap-2">
          <Button size="sm" onClick={handleEnable}>
            {t('action')}
          </Button>
          <Button variant="outline" size="sm" onClick={handleDismiss}>
            {t('dismiss')}
          </Button>
        </div>
      </Card>
    </aside>
  );
}
