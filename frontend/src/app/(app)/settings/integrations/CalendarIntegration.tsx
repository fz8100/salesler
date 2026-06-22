'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Calendar } from 'lucide-react';
import {
  useGetCalendarStatusQuery,
  useLazyGetCalendarAuthUrlQuery,
  useDisconnectCalendarMutation,
  useGetCalendarListQuery,
  useUpdateCalendarConfigMutation,
} from '@/store/api/integrationsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Badge from '@/components/Badge';

export default function CalendarIntegration() {
  const t = useTranslations('settings.integrations.calendar');
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false);
  const [error, setError] = useState('');

  const { data: status, isLoading: loading } = useGetCalendarStatusQuery();
  const [triggerGetAuthUrl, { isFetching: connecting }] = useLazyGetCalendarAuthUrlQuery();
  const [disconnectCalendar, { isLoading: disconnecting }] = useDisconnectCalendarMutation();
  // S17.05: Calendar selection
  const isConnected = status?.connected || status?.status === 'error';
  const { data: calendarList } = useGetCalendarListQuery(undefined, { skip: !isConnected });
  const [updateConfig, { isLoading: savingConfig }] = useUpdateCalendarConfigMutation();

  const handleConnect = async () => {
    setError('');
    try {
      const result = await triggerGetAuthUrl({});
      if (result.data?.url) {
        window.location.href = result.data.url;
      }
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleDisconnect = async () => {
    setError('');
    try {
      await disconnectCalendar().unwrap();
      setConfirmingDisconnect(false);
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleToggleCalendar = async (calendarId: string, isSelected: boolean) => {
    if (!calendarList?.calendars) return;
    const currentIds = calendarList.calendars.filter((c) => c.selected).map((c) => c.calendarId);
    const newIds = isSelected
      ? [...currentIds, calendarId]
      : currentIds.filter((id) => id !== calendarId);
    try {
      await updateConfig({ selectedCalendarIds: newIds }).unwrap();
    } catch {
      setError(t('errors.generic'));
    }
  };

  return (
    <Card>
      <div className="p-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50">
              <Calendar className="h-6 w-6 text-blue-500" />
            </div>
            <div>
              <Typography variant="h4">{t('title')}</Typography>
              <Typography variant="bodySm" className="text-neutral-500">
                {t('description')}
              </Typography>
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
                    {status.status === 'connected'
                      ? t('connected')
                      : t('statusError')}
                  </Badge>
                  <Typography variant="bodyMd" className="font-medium">
                    {status.email}
                  </Typography>
                </div>
                {status.lastSuccessAt && (
                  <Typography variant="bodySm" className="mt-0.5 text-neutral-500">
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
                  className="active:scale-95"
                  onClick={() => setConfirmingDisconnect(true)}
                >
                  {t('disconnectButton')}
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="active:scale-95"
                    onClick={() => setConfirmingDisconnect(false)}
                    disabled={disconnecting}
                  >
                    {t('cancel')}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    className="active:scale-95"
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

        {/* S17.05: Calendar selection checkboxes */}
        {!loading && isConnected && calendarList?.calendars && calendarList.calendars.length > 0 && (
          <div className="mt-4">
            <Typography variant="bodySm" className="mb-2 font-medium text-neutral-700">
              {t('selectCalendars')}
            </Typography>
            <div className="space-y-2 rounded-xl border-2 border-neutral-200 p-3">
              {calendarList.calendars.map((cal) => (
                <Typography variant="label" as="label" key={cal.calendarId} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cal.selected}
                    disabled={savingConfig}
                    onChange={(e) => handleToggleCalendar(cal.calendarId, e.target.checked)}
                    className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
                  />
                  <Typography variant="bodySm" className="text-neutral-700">
                    {cal.name}
                    {cal.primary && (
                      <Typography variant="bodyXs" className="ml-1 text-neutral-400">(Primary)</Typography>
                    )}
                  </Typography>
                </Typography>
              ))}
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
            <Typography variant="bodySm" className="text-red-600">
              {error}
            </Typography>
          </div>
        )}

        {!loading && !isConnected && (
          <div className="mt-4">
            <Button size="sm" className="active:scale-95" onClick={handleConnect} loading={connecting}>
              {t('connectButton')}
            </Button>
          </div>
        )}

        <Typography variant="bodySm" className="mt-3 text-neutral-400">
          {t('security')}
        </Typography>
      </div>
    </Card>
  );
}
