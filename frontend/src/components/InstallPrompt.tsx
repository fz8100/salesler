'use client';

import { useEffect, useState, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const STORAGE_KEY_DISMISS = 'salesler_install_dismissed_at';
const STORAGE_KEY_SESSIONS = 'salesler_session_count';
const DISMISS_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_SESSIONS = 2;

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) && !('MSStream' in window);
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    ('standalone' in navigator && (navigator as unknown as { standalone: boolean }).standalone)
  );
}

function shouldShow(): boolean {
  if (isStandalone()) return false;
  const dismissedAt = localStorage.getItem(STORAGE_KEY_DISMISS);
  if (dismissedAt) {
    const elapsed = Date.now() - Number(dismissedAt);
    if (elapsed < DISMISS_COOLDOWN_MS) return false;
  }
  const sessions = Number(localStorage.getItem(STORAGE_KEY_SESSIONS) ?? '0');
  return sessions >= MIN_SESSIONS;
}

function incrementSessions(): void {
  const key = 'salesler_session_id';
  const currentId = sessionStorage.getItem(key);
  if (currentId) return;
  sessionStorage.setItem(key, '1');
  const count = Number(localStorage.getItem(STORAGE_KEY_SESSIONS) ?? '0');
  localStorage.setItem(STORAGE_KEY_SESSIONS, String(count + 1));
}

export default function InstallPrompt() {
  const t = useTranslations('install');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIos, setShowIos] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    incrementSessions();
    if (!shouldShow()) return;

    if (isIosSafari()) {
      setShowIos(true);
      setVisible(true);
      return;
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener('beforeinstallprompt', handler);

    const installedHandler = () => {
      setVisible(false);
      setDeferredPrompt(null);
    };
    window.addEventListener('appinstalled', installedHandler);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installedHandler);
    };
  }, []);

  const handleDismiss = useCallback(() => {
    localStorage.setItem(STORAGE_KEY_DISMISS, String(Date.now()));
    setVisible(false);
    setDeferredPrompt(null);
    setShowIos(false);
  }, []);

  const handleInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      setDeferredPrompt(null);
    }
    setVisible(false);
  }, [deferredPrompt]);

  if (!visible) return null;

  return (
    <aside
      className="fixed bottom-20 right-4 z-50 w-80 animate-fade-in-up md:bottom-4"
      role="complementary"
      aria-label={t('title')}
    >
      <Card variant="glass" padding="md" className="shadow-overlay">
        <Typography variant="h4">{showIos ? t('iosTitle') : t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-600">
          {showIos ? t('iosDescription') : t('description')}
        </Typography>

        {showIos ? (
          <ol className="mt-3 list-inside list-decimal space-y-1">
            <li>
              <Typography variant="bodySm" as="span" className="text-slate-600">
                {t('iosStep1')}
              </Typography>
            </li>
            <li>
              <Typography variant="bodySm" as="span" className="text-slate-600">
                {t('iosStep2')}
              </Typography>
            </li>
            <li>
              <Typography variant="bodySm" as="span" className="text-slate-600">
                {t('iosStep3')}
              </Typography>
            </li>
          </ol>
        ) : null}

        <div className="mt-3 flex gap-2">
          {showIos ? null : (
            <Button size="sm" onClick={handleInstall}>
              {t('action')}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleDismiss}>
            {t('dismiss')}
          </Button>
        </div>
      </Card>
    </aside>
  );
}
