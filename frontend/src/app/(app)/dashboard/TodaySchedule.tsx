'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

interface CalendarAttendee {
  email: string;
  displayName?: string;
  responseStatus: string;
}

interface CalendarEvent {
  eventId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  attendees: CalendarAttendee[];
  linkedDealId?: string;
  linkSource: 'auto' | 'user' | 'none';
  location?: string;
  isSalesRelevant?: boolean;
}

interface CalendarStatus {
  connected: boolean;
}

export default function TodaySchedule() {
  const t = useTranslations('dashboard.schedule');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadData = useCallback(async () => {
    setError(false);
    try {
      const status = await apiClient.get<CalendarStatus>('/calendar/status');
      setConnected(status.connected);

      if (status.connected) {
        const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local tz
        const data = await apiClient.get<{ events: CalendarEvent[] }>(
          `/calendar/events?date=${today}`,
        );
        setEvents(data.events);
      }
    } catch {
      setError(true);
      setConnected(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleConnect = async () => {
    try {
      const data = await apiClient.get<{ url: string }>('/calendar/auth-url');
      window.location.href = data.url;
    } catch {
      setError(true);
    }
  };

  if (loading) {
    return (
      <Card>
        <div className="p-4">
          <Typography variant="h4">{t('title')}</Typography>
          <div className="mt-3 space-y-2">
            <div className="h-10 animate-pulse rounded bg-slate-100" />
            <div className="h-10 animate-pulse rounded bg-slate-100" />
          </div>
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <div className="p-4">
          <Typography variant="h4">{t('title')}</Typography>
          <Typography variant="bodySm" className="mt-2 text-amber-600">
            {t('error')}
          </Typography>
          <Button size="sm" variant="secondary" className="mt-2" onClick={loadData}>
            {t('retry')}
          </Button>
        </div>
      </Card>
    );
  }

  if (!connected) {
    return (
      <Card>
        <div className="p-4">
          <Typography variant="h4">{t('title')}</Typography>
          <Typography variant="bodySm" className="mt-2 text-slate-500">
            {t('connectCta')}
          </Typography>
          <Button size="sm" className="mt-3" onClick={handleConnect}>
            {t('connectButton')}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card>
      <div className="p-4">
        <Typography variant="h4">{t('title')}</Typography>

        {events.length === 0 && (
          <Typography variant="bodySm" className="mt-3 text-slate-400">
            {t('empty')}
          </Typography>
        )}

        {events.length > 0 && (
          <div className="mt-3 space-y-2">
            {events.map((event) => (
              <EventRow
                key={event.eventId}
                event={event}
                onUpdate={loadData}
              />
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

function EventRow({
  event,
  onUpdate,
}: {
  event: CalendarEvent;
  onUpdate: () => void;
}) {
  const t = useTranslations('dashboard.schedule');
  const [unlinking, setUnlinking] = useState(false);

  const timeStr = event.allDay
    ? t('allDay')
    : `${formatTime(event.start)} – ${formatTime(event.end)}`;

  const handleUnlink = async () => {
    setUnlinking(true);
    try {
      await apiClient.post(`/calendar/events/${event.eventId}/unlink`);
      onUpdate();
    } catch {
      // Error will show on refresh
    } finally {
      setUnlinking(false);
    }
  };

  const attendeeNames = event.attendees
    .slice(0, 3)
    .map((a) => a.displayName ?? a.email)
    .join(', ');
  const extraCount = event.attendees.length - 3;

  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Typography variant="bodySm" className="shrink-0 text-slate-500">
              {timeStr}
            </Typography>
            <Typography variant="bodyMd" className="truncate font-medium">
              {event.title}
            </Typography>
          </div>

          {event.attendees.length > 0 && (
            <Typography variant="bodyXs" className="mt-0.5 text-slate-400">
              {attendeeNames}
              {extraCount > 0 ? ` +${extraCount}` : ''}
            </Typography>
          )}

          {event.location && (
            <Typography variant="bodyXs" className="mt-0.5 text-slate-400">
              {event.location}
            </Typography>
          )}

          {event.linkedDealId && (
            <div className="mt-1 flex items-center gap-2">
              <Link
                href={`/deals/${event.linkedDealId}`}
                className="text-xs text-accent-600 hover:underline"
              >
                <Typography variant="bodyXs" as="span" className="text-accent-600">
                  {t('linkedTo')} &rarr;
                </Typography>
              </Link>
              <button
                onClick={handleUnlink}
                disabled={unlinking}
                className="text-xs text-slate-400 hover:text-slate-600"
              >
                <Typography variant="bodyXs" as="span">
                  {t('unlinkDeal')}
                </Typography>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}
