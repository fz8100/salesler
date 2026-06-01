'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import { addRealtimeStatusListener, type RealtimeStatus } from '@/hooks/useRealtime';

/**
 * Fixed bottom-right banner shown when the browser is offline or the
 * WebSocket connection has entered degraded mode after 10 failed attempts.
 * Renders nothing when fully connected and online.
 */
export default function ConnectionStatus() {
  const t = useTranslations('realtime');
  const [browserOnline, setBrowserOnline] = useState(true);
  const [wsStatus, setWsStatus] = useState<RealtimeStatus>('connected');

  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const removeListener = addRealtimeStatusListener(setWsStatus);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      removeListener();
    };
  }, []);

  const isDegraded = wsStatus === 'degraded';
  const isOffline = !browserOnline;
  const isReconnecting = wsStatus === 'connecting' && browserOnline;

  if (!isOffline && !isDegraded && !isReconnecting) return null;

  let message = t('reconnecting');
  if (isOffline) message = t('offline');
  if (isDegraded) message = t('degraded');

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-20 right-4 z-50 rounded border border-amber-300 bg-amber-100 px-3 py-2 shadow-md md:bottom-4"
    >
      <Typography variant="caption" className="text-amber-800">
        {message}
      </Typography>
    </aside>
  );
}
