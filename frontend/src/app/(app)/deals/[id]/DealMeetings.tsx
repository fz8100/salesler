'use client';

import Link from 'next/link';
import { Calendar, Clock } from 'lucide-react';
import { useGetCalendarEventsQuery } from '@/store/api/integrationsApi';
import Typography from '@/components/Typography';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import EmptyState from '@/components/EmptyState';

// S17.04: Show linked calendar events on the deal detail page

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function DealMeetings({ dealId }: { dealId: string }) {
  // Fetch a wide date range of events to find ones linked to this deal
  const today = new Date().toLocaleDateString('en-CA');
  const { data, isLoading } = useGetCalendarEventsQuery({ date: today });

  const linkedEvents = (data?.events ?? []).filter((e) => e.dealId === dealId);

  return (
    <Card padding="none" className="rounded-xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Calendar className="h-4 w-4 text-slate-400" />
          Meetings
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading && (
          <div className="space-y-2">
            <div className="h-8 animate-shimmer rounded-lg bg-slate-100" />
            <div className="h-8 animate-shimmer rounded-lg bg-slate-100" />
          </div>
        )}

        {!isLoading && linkedEvents.length === 0 && (
          <EmptyState
            icon={<Calendar className="h-6 w-6" />}
            title="No linked meetings"
            className="py-6"
          />
        )}

        {!isLoading && linkedEvents.length > 0 && (
          <div className="space-y-2">
            {linkedEvents.map((event) => (
              <div
                key={event.eventId}
                className="flex items-start gap-2 rounded-lg p-2 transition-colors hover:bg-slate-50"
              >
                <Clock className="mt-0.5 h-4 w-4 flex-shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <Typography variant="bodySm" className="truncate font-medium">
                    {event.title}
                  </Typography>
                  <Typography variant="bodyXs" className="text-slate-500">
                    {formatDate(event.start)} {formatTime(event.start)} &ndash; {formatTime(event.end)}
                  </Typography>
                  {event.attendees && event.attendees.length > 0 && (
                    <Typography variant="bodyXs" className="mt-0.5 truncate text-slate-400">
                      {event.attendees.map((a) => a.name ?? a.email).join(', ')}
                    </Typography>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
