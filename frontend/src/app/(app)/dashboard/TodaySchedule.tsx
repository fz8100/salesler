'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import EmptyState from '@/components/EmptyState';
import {
  useGetCalendarStatusQuery,
  useGetCalendarEventsQuery,
  useLazyGetCalendarAuthUrlQuery,
  useUnlinkCalendarEventMutation,
} from '@/store/api/integrationsApi';
import { Calendar, Clock } from 'lucide-react';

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

export default function TodaySchedule() {
  const t = useTranslations('dashboard.schedule');

  const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD

  const {
    data: statusData,
    isLoading: statusLoading,
    isError: statusError,
    refetch: refetchStatus,
  } = useGetCalendarStatusQuery();

  const connected = statusData?.connected ?? false;

  const {
    data: eventsData,
    isLoading: eventsLoading,
    refetch: refetchEvents,
  } = useGetCalendarEventsQuery({ date: today }, { skip: !connected });

  const [fetchAuthUrl] = useLazyGetCalendarAuthUrlQuery();

  const loading = statusLoading || (connected && eventsLoading);
  const error = statusError;

  // S17.07: Map API event shape to local interface (start/end aligned with backend)
  const events: CalendarEvent[] = (eventsData?.events ?? []).map((e) => ({
    eventId: e.eventId,
    title: e.title,
    start: e.start,
    end: e.end,
    allDay: false,
    attendees: (e.attendees ?? []).map((a) => ({
      email: a.email,
      displayName: a.name,
      responseStatus: 'accepted',
    })),
    linkedDealId: e.dealId,
    linkSource: e.dealId ? 'auto' : 'none',
  }));

  const handleConnect = async () => {
    try {
      const data = await fetchAuthUrl({}).unwrap();
      window.location.href = data.url;
    } catch {
      // error is surfaced via refetch on next load
    }
  };

  const handleRetry = () => {
    refetchStatus();
    if (connected) refetchEvents();
  };

  if (loading) {
    return (
      <Card padding="none" className="p-5">
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="h-10 animate-shimmer rounded-lg" />
            <div className="h-10 animate-shimmer rounded-lg" />
          </div>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card padding="none" className="p-5">
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <Typography variant="bodySm" className="text-amber-600">
            {t('error')}
          </Typography>
          <Button size="sm" variant="outline" className="mt-2" onClick={handleRetry}>
            {t('retry')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!connected) {
    return (
      <Card padding="none" className="p-5">
        <CardHeader>
          <CardTitle>{t('title')}</CardTitle>
        </CardHeader>
        <CardContent>
          <Typography variant="bodySm" className="text-slate-500">
            {t('connectCta')}
          </Typography>
          <Button size="sm" className="mt-3" onClick={handleConnect}>
            {t('connectButton')}
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card padding="none" className="p-5">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {events.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-5 w-5" />}
            title={t('empty')}
            compact
          />
        ) : (
          <div>
            {events.map((event) => (
              <EventRow key={event.eventId} event={event} onUpdate={refetchEvents} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EventRow({ event, onUpdate }: { event: CalendarEvent; onUpdate: () => void }) {
  const t = useTranslations('dashboard.schedule');
  const [unlinkEvent, { isLoading: unlinking }] = useUnlinkCalendarEventMutation();

  const timeStr = event.allDay
    ? t('allDay')
    : `${formatTime(event.start)} – ${formatTime(event.end)}`;

  const handleUnlink = async () => {
    try {
      await unlinkEvent(event.eventId).unwrap();
      onUpdate();
    } catch {
      // Error will show on refresh
    }
  };

  const extraCount = event.attendees.length - 3;

  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors duration-200">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg icon-bg-blue">
          <Clock className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <Typography variant="bodySm" className="shrink-0 text-slate-500">
              {timeStr}
            </Typography>
            <Typography variant="bodyMd" className="truncate font-medium">
              {event.title}
            </Typography>
          </div>

          {event.attendees.length > 0 && (
            <div className="mt-1 flex items-center gap-1">
              {event.attendees.slice(0, 3).map((a, i) => (
                <span
                  key={i}
                  className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-200 text-[9px] font-medium text-slate-600"
                  title={a.displayName ?? a.email}
                >
                  {(a.displayName ?? a.email).charAt(0).toUpperCase()}
                </span>
              ))}
              {extraCount > 0 && (
                <Typography variant="bodyXs" className="text-slate-400">+{extraCount}</Typography>
              )}
            </div>
          )}

          {event.linkedDealId && (
            <div className="mt-1 flex items-center gap-2">
              <Link
                href={`/deals/${event.linkedDealId}`}
                className="text-xs text-accent-600 hover:underline"
              >
                {t('linkedTo')} &rarr;
              </Link>
              <button
                onClick={handleUnlink}
                disabled={unlinking}
                className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
              >
                {t('unlinkDeal')}
              </button>
            </div>
          )}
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
