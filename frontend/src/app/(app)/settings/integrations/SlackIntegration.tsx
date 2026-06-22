'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { MessageSquare } from 'lucide-react';
import {
  useGetSlackStatusQuery,
  useGetSlackChannelsQuery,
  useLazyGetSlackAuthUrlQuery,
  useDisconnectSlackMutation,
  useUpdateSlackChannelMutation,
  useUpdateSlackNotificationConfigMutation,
} from '@/store/api/integrationsApi';
import { useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import ToggleSwitch from '@/components/ToggleSwitch';
import UpgradeModal from '@/components/UpgradeModal';

const SLACK_ICON = (
  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50">
    <MessageSquare className="h-6 w-6 text-purple-500" />
  </div>
);

export default function SlackIntegration() {
  const t = useTranslations('settings.integrations.slack');
  const user = useAppSelector((s) => s.auth.user);
  const isFree = user?.tier === 'free';
  const isOwner = user?.role === 'owner';

  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [showChannels, setShowChannels] = useState(false);
  const [togglingChannel, setTogglingChannel] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [showUpgrade, setShowUpgrade] = useState(false);

  const { data: statusData, isLoading: loading } = useGetSlackStatusQuery();
  const { data: channelsData } = useGetSlackChannelsQuery(undefined, { skip: !showChannels });
  const [triggerGetAuthUrl, { isFetching: connecting }] = useLazyGetSlackAuthUrlQuery();
  const [disconnectSlack, { isLoading: disconnecting }] = useDisconnectSlackMutation();
  const [updateSlackChannel] = useUpdateSlackChannelMutation();
  const [updateSlackNotificationConfig] = useUpdateSlackNotificationConfigMutation();

  const status = statusData ?? null;
  const channels = channelsData?.channels ?? [];

  const handleConnect = async () => {
    setError('');
    try {
      const result = await triggerGetAuthUrl();
      if (result.data?.url) {
        window.location.href = result.data.url;
        return;
      }
      // RTK Query returns errors in result.error, not via throw
      if (result.error) {
        const status = (result.error as { status?: number }).status;
        if (status === 402) { setShowUpgrade(true); return; }
        if (status === 403) { setError(t('ownerOnly')); return; }
        const msg = (result.error as { data?: { message?: string } }).data?.message;
        if (msg?.includes('not configured')) {
          setError(t('notConfigured'));
          return;
        }
      }
      setError(t('errors.generic'));
    } catch (err) {
      const s = (err as { status?: number }).status;
      if (s === 402) setShowUpgrade(true);
      else if (s === 403) setError(t('ownerOnly'));
      else setError(t('errors.generic'));
    }
  };

  const handleDisconnect = async () => {
    setError('');
    try {
      await disconnectSlack().unwrap();
      setConfirmingDisconnect(false);
      setShowChannels(false);
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleToggleChannel = async (channelId: string, isMonitored: boolean) => {
    setTogglingChannel(channelId);
    try {
      await updateSlackChannel({ channelId, isMonitored }).unwrap();
    } catch {
      setError(t('errors.generic'));
    } finally {
      setTogglingChannel(null);
    }
  };

  const handleNotificationChannel = async (channelId: string | null) => {
    try {
      await updateSlackNotificationConfig({ notificationChannelId: channelId ?? '' }).unwrap();
    } catch {
      setError(t('errors.generic'));
    }
  };

  const isConnected = status?.connected || status?.status === 'error';

  if (isFree) {
    return (
      <>
        <Card>
          <div className="p-6">
            <div className="flex items-center gap-3">
              {SLACK_ICON}
              <div>
                <Typography variant="h4">{t('upgradeTitle')}</Typography>
                <Typography variant="bodySm" className="text-neutral-500">{t('upgradeDescription')}</Typography>
              </div>
            </div>
            <div className="mt-4">
              <Button size="sm" className="active:scale-95" onClick={() => setShowUpgrade(true)}>{t('upgradeCta')}</Button>
            </div>
          </div>
        </Card>
        <UpgradeModal
          open={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          title={t('upgradeTitle')}
          description={t('upgradeDescription')}
          currentTier="free"
        />
      </>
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
              <Typography variant="bodySm" className="text-neutral-500">{t('description')}</Typography>
            </div>
          </div>
        </div>

        {loading && (
          <div className="mt-4 space-y-2">
            <div className="h-4 w-48 animate-shimmer rounded-xl bg-neutral-100" />
            <div className="h-4 w-32 animate-shimmer rounded-xl bg-neutral-100" />
          </div>
        )}

        {!loading && isConnected && status && (
          <div className="mt-4">
            <div className="flex items-center justify-between rounded-xl border-2 border-neutral-200 p-3">
              <div>
                <div className="flex items-center gap-2">
                  <Badge
                    variant={status.status === 'connected' ? 'success' : 'warning'}
                    dot
                    size="sm"
                  >
                    {status.status === 'connected' ? t('connected') : t('statusError')}
                  </Badge>
                  <Typography variant="bodyMd" className="font-medium">{status.teamName}</Typography>
                </div>
                {status.channelsMonitored !== undefined && (
                  <Typography variant="bodySm" className="mt-0.5 text-neutral-500">
                    {t('channelsMonitored', { count: status.channelsMonitored })}
                  </Typography>
                )}
                {status.lastSuccessAt && (
                  <Typography variant="bodySm" className="mt-0.5 text-neutral-500">
                    {t('lastSync', { time: new Date(status.lastSuccessAt).toLocaleString() })}
                  </Typography>
                )}
                {status.status === 'error' && status.lastError && (
                  <Typography variant="bodySm" className="mt-0.5 text-amber-600">{status.lastError}</Typography>
                )}
              </div>
              <div className="flex items-center gap-2">
                {isOwner && !confirmingDisconnect && (
                  <Button variant="danger" size="sm" className="active:scale-95" onClick={() => setConfirmingDisconnect(true)}>
                    {t('disconnectButton')}
                  </Button>
                )}
                {confirmingDisconnect && (
                  <>
                    <Button variant="secondary" size="sm" className="active:scale-95" onClick={() => setConfirmingDisconnect(false)} disabled={disconnecting}>
                      {t('cancel')}
                    </Button>
                    <Button variant="danger" size="sm" className="active:scale-95" onClick={handleDisconnect} loading={disconnecting}>
                      {t('confirmDisconnectButton')}
                    </Button>
                  </>
                )}
              </div>
            </div>

            {isOwner && (
              <div className="mt-3">
                <Button variant="secondary" size="sm" className="active:scale-95" onClick={() => setShowChannels(!showChannels)}>
                  {showChannels ? t('cancel') : t('channelsTitle')}
                </Button>
              </div>
            )}

            {showChannels && (
              <div className="mt-3 space-y-2">
                <Typography variant="bodySm" className="text-neutral-500">{t('channelsDescription')}</Typography>
                <div className="rounded-xl border-2 border-neutral-200 p-3">
                  <Typography variant="bodySm" className="mb-2 font-medium">{t('notificationChannel')}</Typography>
                  <select
                    className="h-12 min-h-[48px] w-full rounded-lg border-2 border-neutral-300 px-2 py-1.5 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
                    value={status.notificationChannelId ?? ''}
                    onChange={(e) => handleNotificationChannel(e.target.value || null)}
                  >
                    <option value="">{t('notificationChannelNone')}</option>
                    {channels.filter((ch) => ch.type === 'channel' || ch.type === 'group').map((ch) => (
                      <option key={ch.channelId} value={ch.channelId}>#{ch.name}</option>
                    ))}
                  </select>
                  <Typography variant="bodySm" className="mt-1 text-neutral-400">{t('notificationChannelDescription')}</Typography>
                </div>
                {channels.length === 0 && (
                  <Typography variant="bodySm" className="text-neutral-400">{t('noChannels')}</Typography>
                )}
                <div className="max-h-64 space-y-1 overflow-y-auto">
                  {channels.map((ch) => (
                    <div key={ch.channelId} className="flex items-center justify-between rounded-xl border-2 border-neutral-100 px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Typography variant="bodySm" className="font-medium">
                          {ch.type === 'channel' || ch.type === 'group' ? `#${ch.name}` : ch.name}
                        </Typography>
                        {ch.isSlackConnect && (
                          <Badge variant="primary" size="sm">{t('slackConnect')}</Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Typography variant="bodySm" className="text-neutral-400">{t('monitoring')}</Typography>
                        <ToggleSwitch
                          size="sm"
                          checked={ch.isMonitored}
                          disabled={togglingChannel === ch.channelId}
                          onChange={() => handleToggleChannel(ch.channelId, !ch.isMonitored)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
            <Typography variant="bodySm" className="text-red-600">{error}</Typography>
          </div>
        )}

        {!loading && !isConnected && isOwner && (
          <div className="mt-4">
            <Button size="sm" className="active:scale-95" onClick={handleConnect} loading={connecting}>{t('connectButton')}</Button>
          </div>
        )}

        {!loading && !isConnected && !isOwner && (
          <Typography variant="bodySm" className="mt-3 text-neutral-400">{t('ownerOnly')}</Typography>
        )}

        <Typography variant="bodySm" className="mt-3 text-neutral-400">{t('security')}</Typography>
      </div>
      <UpgradeModal
        open={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        title={t('upgradeTitle')}
        description={t('upgradeDescription')}
        currentTier={(user?.tier ?? 'free') as 'free' | 'solo' | 'team'}
      />
    </Card>
  );
}
