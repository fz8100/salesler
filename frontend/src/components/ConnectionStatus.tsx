'use client';
import { useEffect, useState, useRef } from 'react';
import { useTranslations } from 'next-intl';
import Badge from '@/components/Badge';
import { addRealtimeStatusListener, type RealtimeStatus } from '@/hooks/useRealtime';
import { WifiOff, AlertTriangle, RefreshCw, Wifi } from 'lucide-react';

export default function ConnectionStatus() {
  const t = useTranslations('realtime');
  const [browserOnline, setBrowserOnline] = useState(true);
  const [wsStatus, setWsStatus] = useState<RealtimeStatus>('connected');
  const [showConnected, setShowConnected] = useState(false);
  const prevStatusRef = useRef<RealtimeStatus>('connected');

  useEffect(() => {
    const handleOnline = () => setBrowserOnline(true);
    const handleOffline = () => setBrowserOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const removeListener = addRealtimeStatusListener((status) => {
      // Show brief "Connected" indicator when recovering from a disconnected state
      if (status === 'connected' && prevStatusRef.current !== 'connected') {
        setShowConnected(true);
        setTimeout(() => setShowConnected(false), 3000);
      }
      prevStatusRef.current = status;
      setWsStatus(status);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      removeListener();
    };
  }, []);

  const isDegraded = wsStatus === 'degraded';
  const isOffline = !browserOnline;
  const isReconnecting = wsStatus === 'connecting' && browserOnline;

  if (!isOffline && !isDegraded && !isReconnecting && !showConnected) return null;

  let message = t('reconnecting');
  let icon = <RefreshCw className="h-4 w-4 animate-spin" />;
  let variant: 'warning' | 'danger' | 'success' = 'warning';

  if (isOffline) {
    message = t('offline');
    icon = <WifiOff className="h-4 w-4" />;
    variant = 'danger';
  } else if (isDegraded) {
    message = t('degraded');
    icon = <AlertTriangle className="h-4 w-4" />;
  } else if (showConnected && !isReconnecting) {
    message = t('connected');
    icon = <Wifi className="h-4 w-4" />;
    variant = 'success';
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
