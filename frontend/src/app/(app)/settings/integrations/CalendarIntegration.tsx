'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

interface CalendarStatus {
  connected: boolean;
  email?: string;
  status?: string;
  lastSuccessAt?: string;
  lastError?: string;
  selectedCalendarIds?: string[];
}

export default function CalendarIntegration() {
  const t = useTranslations('settings.integrations.calendar');
  const [status, setStatus] = useState<CalendarStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    try {
      const data = await apiClient.get<CalendarStatus>('/calendar/status');
      setStatus(data);
    } catch {
      setStatus({ connected: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleConnect = async () => {
    setConnecting(true);
    setError('');
    try {
      const data = await apiClient.get<{ url: string }>('/calendar/auth-url');
      window.location.href = data.url;
    } catch {
      setError(t('errors.generic'));
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setError('');
    try {
      await apiClient.delete('/calendar/disconnect');
      setConfirmingDisconnect(false);
      await loadStatus();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setDisconnecting(false);
    }
  };

  const isConnected = status?.connected || status?.status === 'error';

  return (
    <Card>
      <div className="p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50">
              <svg className="h-6 w-6 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 002 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z" />
              </svg>
            </div>
            <div>
              <Typography variant="h4">{t('title')}</Typography>
              <Typography variant="bodySm" className="text-slate-500">
                {t('description')}
              </Typography>
            </div>
          </div>
        </div>

        {loading && (
          <div className="mt-4 space-y-2">
            <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
            <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
          </div>
        )}

        {!loading && isConnected && status && (
          <div className="mt-4">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      status.status === 'connected'
                        ? 'bg-emerald-500'
                        : 'bg-amber-500'
                    }`}
                    aria-hidden="true"
                  />
                  <Typography variant="bodyMd" className="font-medium">
                    {status.email}
                  </Typography>
                  <Typography variant="bodySm" className="text-slate-400">
                    {status.status === 'connected'
                      ? t('connected')
                      : t('statusError')}
                  </Typography>
                </div>
                {status.lastSuccessAt && (
                  <Typography variant="bodySm" className="mt-0.5 text-slate-500">
                    {t('lastSync', {
                      time: new Date(status.lastSuccessAt).toLocaleString(),
                    })}
                  </Typography>
                )}
                {status.status === 'error' && status.lastError && (
                  <Typography variant="bodySm" className="mt-0.5 text-amber-600">
                    {status.lastError}
                  </Typography>
                )}
              </div>
              {!confirmingDisconnect ? (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setConfirmingDisconnect(true)}
                >
                  {t('disconnectButton')}
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirmingDisconnect(false)}
                    disabled={disconnecting}
                  >
                    {t('cancel')}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={handleDisconnect}
                    loading={disconnecting}
                  >
                    {t('confirmDisconnectButton')}
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded border border-red-200 bg-red-50 p-3">
            <Typography variant="bodySm" className="text-red-600">
              {error}
            </Typography>
          </div>
        )}

        {!loading && !isConnected && (
          <div className="mt-4">
            <Button size="sm" onClick={handleConnect} loading={connecting}>
              {t('connectButton')}
            </Button>
          </div>
        )}

        <Typography variant="bodySm" className="mt-3 text-slate-400">
          {t('security')}
        </Typography>
      </div>
    </Card>
  );
}
