'use client';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Badge from '@/components/Badge';
import { addRealtimeStatusListener, type RealtimeStatus } from '@/hooks/useRealtime';
import { WifiOff, AlertTriangle, RefreshCw } from 'lucide-react';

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
  let icon = <RefreshCw className="h-4 w-4 animate-spin" />;
  let variant: 'warning' | 'danger' = 'warning';

  if (isOffline) {
    message = t('offline');
    icon = <WifiOff className="h-4 w-4" />;
    variant = 'danger';
  }
  if (isDegraded) {
    message = t('degraded');
    icon = <AlertTriangle className="h-4 w-4" />;
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-20 right-4 z-50 glass rounded-xl border border-slate-200 px-4 py-3 shadow-lg animate-slide-up md:bottom-4"
    >
      <div className="flex items-center gap-2">
        <Badge variant={variant} icon={icon}>
          {message}
        </Badge>
      </div>
    </aside>
  );
}
