'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Input from '@/components/Input';

interface Activity {
  activityId: string;
  type: string;
  title: string;
  description?: string;
  userName?: string;
  createdAt: string;
}

const typeIcons: Record<string, string> = {
  created: 'bg-green-100 text-green-600',
  stage_changed: 'bg-blue-100 text-blue-600',
  value_updated: 'bg-amber-100 text-amber-600',
  note_added: 'bg-slate-100 text-slate-600',
  status_changed: 'bg-purple-100 text-purple-600',
  email_received: 'bg-cyan-100 text-cyan-600',
  email_sent: 'bg-cyan-100 text-cyan-600',
};

export default function DealTimeline({ dealId }: { dealId: string }) {
  const t = useTranslations('deals.detail.timeline');

  const [activities, setActivities] = useState<Activity[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  const loadActivities = useCallback(
    async (append = false, nextCursor?: string) => {
      if (!append) setLoading(true);
      else setLoadingMore(true);

      try {
        const params = new URLSearchParams();
        if (nextCursor) params.set('cursor', nextCursor);
        params.set('limit', '50');

        const res = await apiClient.get<{ activities: Activity[]; cursor?: string }>(
          `/deals/${dealId}/activities?${params.toString()}`,
        );
        if (append) {
          setActivities((prev) => [...prev, ...res.activities]);
        } else {
          setActivities(res.activities);
        }
        setCursor(res.cursor);
      } catch {
        // silently handle
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [dealId],
  );

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const handleAddNote = async () => {
    if (!noteText.trim()) return;
    setAddingNote(true);
    try {
      await apiClient.post(`/deals/${dealId}/activities/note`, {
        body: noteText.trim(),
      });
      setNoteText('');
      loadActivities();
    } catch {
      // silently handle
    } finally {
      setAddingNote(false);
    }
  };

  return (
    <Card className="mt-4 p-6">
      <Typography variant="h4" className="mb-4">{t('title')}</Typography>

      {/* Add note */}
      <div className="mb-4 flex gap-2">
        <Input
          placeholder={t('notePlaceholder')}
          value={noteText}
          onChange={(e) => setNoteText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleAddNote();
            }
          }}
        />
        <Button size="sm" loading={addingNote} onClick={handleAddNote} disabled={!noteText.trim()}>
          {t('addNote')}
        </Button>
      </div>

      {/* Loading */}
      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex gap-3">
              <div className="h-8 w-8 animate-pulse rounded-full bg-slate-100" />
              <div className="flex-1 space-y-1">
                <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-32 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Activities list */}
      {!loading && activities.length === 0 && (
        <Typography variant="bodySm" className="text-slate-400">
          {t('empty')}
        </Typography>
      )}

      {!loading && activities.length > 0 && (
        <div className="space-y-4">
          {activities.map((activity) => (
            <div key={activity.activityId} className="flex gap-3">
              <div
                className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${
                  typeIcons[activity.type] ?? 'bg-slate-100 text-slate-500'
                }`}
              >
                <ActivityIcon type={activity.type} />
              </div>
              <div className="flex-1">
                <Typography variant="bodySm" className="font-medium text-slate-700">
                  {activity.title}
                </Typography>
                {activity.description && (
                  <Typography variant="bodySm" className="mt-0.5 whitespace-pre-wrap text-slate-500">
                    {activity.description}
                  </Typography>
                )}
                <Typography variant="bodyXs" className="mt-0.5 text-slate-400">
                  {new Date(activity.createdAt).toLocaleString()}
                  {activity.userName && ` by ${activity.userName}`}
                </Typography>
              </div>
            </div>
          ))}

          {cursor && (
            <div className="text-center">
              <Button
                variant="ghost"
                size="sm"
                loading={loadingMore}
                onClick={() => loadActivities(true, cursor)}
              >
                Load more
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function ActivityIcon({ type }: { type: string }) {
  switch (type) {
    case 'created':
      return (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
      );
    case 'stage_changed':
      return (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5" />
        </svg>
      );
    case 'note_added':
      return (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
        </svg>
      );
    default:
      return (
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
        </svg>
      );
  }
}
