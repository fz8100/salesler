'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

interface SlackStatus {
  connected: boolean;
  teamName?: string;
  status?: string;
  channelsMonitored?: number;
  notificationChannelId?: string;
  lastSuccessAt?: string;
  lastError?: string;
}

interface SlackChannel {
  channelId: string;
  name: string;
  type: 'im' | 'channel' | 'mpim' | 'group';
  isSlackConnect: boolean;
  isMonitored: boolean;
}

const SLACK_ICON = (
  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-50">
    <svg className="h-6 w-6 text-purple-500" viewBox="0 0 24 24" fill="currentColor">
      <path d="M6 15a2 2 0 01-2 2 2 2 0 01-2-2 2 2 0 012-2h2v2zm1 0a2 2 0 012-2 2 2 0 012 2v5a2 2 0 01-2 2 2 2 0 01-2-2v-5zm2-8a2 2 0 01-2-2 2 2 0 012-2 2 2 0 012 2v2H9zm0 1a2 2 0 012 2 2 2 0 01-2 2H4a2 2 0 01-2-2 2 2 0 012-2h5zm8 2a2 2 0 012-2 2 2 0 012 2 2 2 0 01-2 2h-2v-2zm-1 0a2 2 0 01-2 2 2 2 0 01-2-2V5a2 2 0 012-2 2 2 0 012 2v5zm-2 8a2 2 0 012 2 2 2 0 01-2 2 2 2 0 01-2-2v-2h2zm0-1a2 2 0 01-2-2 2 2 0 012-2h5a2 2 0 012 2 2 2 0 01-2 2h-5z" />
    </svg>
  </div>
);

export default function SlackIntegration() {
  const t = useTranslations('settings.integrations.slack');
  const user = getUser();
  const isFree = user?.tier === 'free';
  const isOwner = user?.role === 'owner';

  const [status, setStatus] = useState<SlackStatus | null>(null);
  const [channels, setChannels] = useState<SlackChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [showChannels, setShowChannels] = useState(false);
  const [togglingChannel, setTogglingChannel] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    try {
      const data = await apiClient.get<SlackStatus>('/slack/status');
      setStatus(data);
    } catch {
      setStatus({ connected: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadStatus(); }, [loadStatus]);

  const loadChannels = async () => {
    try {
      const data = await apiClient.get<{ channels: SlackChannel[] }>('/slack/channels');
      setChannels(data.channels);
    } catch { setError(t('errors.generic')); }
  };

  const handleConnect = async () => {
    setConnecting(true);
    setError('');
    try {
      const data = await apiClient.get<{ url: string }>('/slack/auth-url');
      window.location.href = data.url;
    } catch (err) {
      const s = (err as { status?: number }).status;
      if (s === 402) setError(t('upgradeDescription'));
      else if (s === 403) setError(t('ownerOnly'));
      else setError(t('errors.generic'));
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setError('');
    try {
      await apiClient.delete('/slack/disconnect');
      setConfirmingDisconnect(false);
      setShowChannels(false);
      setChannels([]);
      await loadStatus();
    } catch { setError(t('errors.generic')); }
    finally { setDisconnecting(false); }
  };

  const handleToggleChannel = async (channelId: string, isMonitored: boolean) => {
    setTogglingChannel(channelId);
    try {
      await apiClient.patch(`/slack/channels/${channelId}`, { isMonitored });
      setChannels((prev) => prev.map((ch) =>
        ch.channelId === channelId ? { ...ch, isMonitored } : ch,
      ));
    } catch { setError(t('errors.generic')); }
    finally { setTogglingChannel(null); }
  };

  const handleToggleChannels = async () => {
    if (!showChannels && channels.length === 0) await loadChannels();
    setShowChannels(!showChannels);
  };

  const handleNotificationChannel = async (channelId: string | null) => {
    try {
      await apiClient.patch('/slack/notification-config', { notificationChannelId: channelId });
      setStatus((prev) => prev ? { ...prev, notificationChannelId: channelId ?? undefined } : prev);
    } catch { setError(t('errors.generic')); }
  };

  const isConnected = status?.connected || status?.status === 'error';

  if (isFree) {
    return (
      <Card>
        <div className="p-6">
          <div className="flex items-center gap-3">
            {SLACK_ICON}
            <div>
              <Typography variant="h4">{t('upgradeTitle')}</Typography>
              <Typography variant="bodySm" className="text-slate-500">{t('upgradeDescription')}</Typography>
            </div>
          </div>
          <div className="mt-4">
            <Button size="sm" onClick={() => { window.location.href = '/settings'; }}>{t('upgradeCta')}</Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <div className="p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            {SLACK_ICON}
            <div>
              <Typography variant="h4">{t('title')}</Typography>
              <Typography variant="bodySm" className="text-slate-500">{t('description')}</Typography>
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
                  <span className={`inline-block h-2 w-2 rounded-full ${status.status === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
                  <Typography variant="bodyMd" className="font-medium">{status.teamName}</Typography>
                  <Typography variant="bodySm" className="text-slate-400">
                    {status.status === 'connected' ? t('connected') : t('statusError')}
                  </Typography>
                </div>
                {status.channelsMonitored !== undefined && (
                  <Typography variant="bodySm" className="mt-0.5 text-slate-500">
                    {t('channelsMonitored', { count: status.channelsMonitored })}
                  </Typography>
                )}
                {status.lastSuccessAt && (
                  <Typography variant="bodySm" className="mt-0.5 text-slate-500">
                    {t('lastSync', { time: new Date(status.lastSuccessAt).toLocaleString() })}
                  </Typography>
                )}
                {status.status === 'error' && status.lastError && (
                  <Typography variant="bodySm" className="mt-0.5 text-amber-600">{status.lastError}</Typography>
                )}
              </div>
              <div className="flex items-center gap-2">
                {isOwner && !confirmingDisconnect && (
                  <Button variant="danger" size="sm" onClick={() => setConfirmingDisconnect(true)}>
                    {t('disconnectButton')}
                  </Button>
                )}
                {confirmingDisconnect && (
                  <>
                    <Button variant="secondary" size="sm" onClick={() => setConfirmingDisconnect(false)} disabled={disconnecting}>
                      {t('cancel')}
                    </Button>
                    <Button variant="danger" size="sm" onClick={handleDisconnect} loading={disconnecting}>
                      {t('confirmDisconnectButton')}
                    </Button>
                  </>
                )}
              </div>
            </div>

            {isOwner && (
              <div className="mt-3">
                <Button variant="secondary" size="sm" onClick={handleToggleChannels}>
                  {showChannels ? t('cancel') : t('channelsTitle')}
                </Button>
              </div>
            )}

            {showChannels && (
              <div className="mt-3 space-y-2">
                <Typography variant="bodySm" className="text-slate-500">{t('channelsDescription')}</Typography>
                <div className="rounded-lg border border-slate-200 p-3">
                  <Typography variant="bodySm" className="mb-2 font-medium">{t('notificationChannel')}</Typography>
                  <select className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm" value={status.notificationChannelId ?? ''} onChange={(e) => handleNotificationChannel(e.target.value || null)}>
                    <option value="">{t('notificationChannelNone')}</option>
                    {channels.filter((ch) => ch.type === 'channel' || ch.type === 'group').map((ch) => (
                      <option key={ch.channelId} value={ch.channelId}>#{ch.name}</option>
                    ))}
                  </select>
                  <Typography variant="bodySm" className="mt-1 text-slate-400">{t('notificationChannelDescription')}</Typography>
                </div>
                {channels.length === 0 && (
                  <Typography variant="bodySm" className="text-slate-400">{t('noChannels')}</Typography>
                )}
                <div className="max-h-64 space-y-1 overflow-y-auto">
                  {channels.map((ch) => (
                    <div key={ch.channelId} className="flex items-center justify-between rounded border border-slate-100 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Typography variant="bodySm" className="font-medium">
                          {ch.type === 'channel' || ch.type === 'group' ? `#${ch.name}` : ch.name}
                        </Typography>
                        {ch.isSlackConnect && (
                          <span className="rounded bg-purple-100 px-1.5 py-0.5 text-xs text-purple-700">{t('slackConnect')}</span>
                        )}
                      </div>
                      <label className="flex items-center gap-2">
                        <Typography variant="bodySm" className="text-slate-400">{t('monitoring')}</Typography>
                        <input type="checkbox" checked={ch.isMonitored} disabled={togglingChannel === ch.channelId} onChange={() => handleToggleChannel(ch.channelId, !ch.isMonitored)} className="h-4 w-4 rounded border-slate-300" />
                      </label>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="mt-3 rounded border border-red-200 bg-red-50 p-3">
            <Typography variant="bodySm" className="text-red-600">{error}</Typography>
          </div>
        )}

        {!loading && !isConnected && isOwner && (
          <div className="mt-4">
            <Button size="sm" onClick={handleConnect} loading={connecting}>{t('connectButton')}</Button>
          </div>
        )}

        {!loading && !isConnected && !isOwner && (
          <Typography variant="bodySm" className="mt-3 text-slate-400">{t('ownerOnly')}</Typography>
        )}

        <Typography variant="bodySm" className="mt-3 text-slate-400">{t('security')}</Typography>
      </div>
    </Card>
  );
}
