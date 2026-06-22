'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import {
  Plus,
  ArrowLeftRight,
  PenSquare,
  Clock,
  DollarSign,
  GitBranch,
  Mail,
  Send,
  StickyNote,
  MessageSquare,
  MessageCircle,
} from 'lucide-react';
import { useGetDealActivitiesQuery, useAddActivityNoteMutation, useLazyGetDealEmailContextQuery } from '@/store/api/dealsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Input from '@/components/Input';
import EmptyState from '@/components/EmptyState';
import { Sparkles } from 'lucide-react';
import DraftFollowupModal from './DraftFollowupModal';

interface Activity {
  activityId: string;
  type: string;
  title: string;
  description?: string;
  userName?: string;
  createdAt: string;
}

const typeIconBg: Record<string, string> = {
  created: 'bg-primary-100 text-primary-600',
  stage_changed: 'bg-blue-100 text-blue-600',
  value_updated: 'bg-amber-100 text-amber-600',
  note_added: 'bg-neutral-100 text-neutral-600',
  status_changed: 'bg-purple-100 text-purple-600',
  email_received: 'bg-cyan-100 text-cyan-600',
  email_sent: 'bg-cyan-100 text-cyan-600',
  // S18.04: Slack message activity types
  slack_received: 'bg-violet-100 text-violet-600',
  slack_sent: 'bg-violet-100 text-violet-600',
  // DM activity types
  twitter_dm_received: 'bg-sky-100 text-sky-600',
  twitter_dm_sent: 'bg-sky-100 text-sky-600',
  linkedin_dm_received: 'bg-blue-100 text-blue-600',
  linkedin_dm_sent: 'bg-blue-100 text-blue-600',
};

const ACTIVITY_TYPE_FILTERS = [
  { type: 'all', label: 'All' },
  { type: 'note_added', label: 'Notes' },
  { type: 'email_received,email_sent', label: 'Emails' },
  { type: 'slack_received,slack_sent', label: 'Slack' },
  { type: 'twitter_dm_received,twitter_dm_sent,linkedin_dm_received,linkedin_dm_sent', label: 'DMs' },
  { type: 'stage_changed', label: 'Stage Changes' },
  { type: 'status_changed', label: 'Status' },
  { type: 'value_updated', label: 'Value Changes' },
];

export default function DealTimeline({ dealId }: { dealId: string }) {
  const t = useTranslations('deals.detail.timeline');

  const [cursor, setCursor] = useState<string | undefined>();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [noteText, setNoteText] = useState('');
  const [addingNote, setAddingNote] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');

  const { data, isLoading, isFetching } = useGetDealActivitiesQuery({ dealId, cursor, limit: 50 });
  const [addActivityNote] = useAddActivityNoteMutation();
  const [fetchEmailContext] = useLazyGetDealEmailContextQuery();

  const [showDraftModal, setShowDraftModal] = useState(false);
  const [emailContext, setEmailContext] = useState<{
    threadId?: string;
    replyToEmail?: string;
    replySubject?: string;
    fromEmail?: string;
    inReplyTo?: string;
  }>({});

  const handleDraftReply = async () => {
    try {
      const ctx = await fetchEmailContext(dealId).unwrap();
      if (ctx.hasEmailContext) {
        setEmailContext({
          threadId: ctx.threadId,
          replyToEmail: ctx.replyToEmail,
          replySubject: ctx.replySubject,
          fromEmail: ctx.fromEmail,
          inReplyTo: ctx.inReplyTo,
        });
      }
    } catch {
      // Proceed without email context
    }
    setShowDraftModal(true);
  };

  // Append new activities when data changes (handles initial load + load more)
  useEffect(() => {
    if (!data) return;
    if (!cursor) {
      // Initial load or refresh — replace the list
      setActivities(data.activities as unknown as Activity[]);
    } else {
      // Load more — append to existing list
      setActivities((prev) => [...prev, ...(data.activities as unknown as Activity[])]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const handleLoadMore = () => {
    if (data?.cursor) {
      setCursor(data.cursor);
    }
  };

  const handleAddNote = async () => {
    if (!noteText.trim()) return;
    setAddingNote(true);
    try {
      await addActivityNote({ dealId, body: noteText.trim() }).unwrap();
      setNoteText('');
      // Reset cursor to reload from beginning to show new note
      setCursor(undefined);
      setActivities([]);
    } catch {
      // silently handle
    } finally {
      setAddingNote(false);
    }
  };

  const loading = isLoading && activities.length === 0;
  const loadingMore = isFetching && activities.length > 0;

  return (
    <Card padding="none" className="mt-4 rounded-[24px]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Clock className="h-4 w-4 text-neutral-400" />
          {t('title')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {/* Activity type filter chips (S7.19) */}
        <div className="mb-3 flex flex-wrap gap-2">
          {ACTIVITY_TYPE_FILTERS.map((f) => (
            <button
              key={f.type}
              onClick={() => setTypeFilter(f.type)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-all duration-200 ${
                typeFilter === f.type
                  ? 'bg-primary-100 text-primary-700'
                  : 'bg-neutral-100 text-neutral-500 hover:bg-neutral-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Add note */}
        <div className="mb-4 flex gap-2">
          <Input
            placeholder={t('notePlaceholder')}
            leftIcon={<StickyNote className="h-4 w-4" />}
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleAddNote();
              }
            }}
          />
          <Button size="sm" loading={addingNote} onClick={handleAddNote} disabled={!noteText.trim()} className="transition-all duration-200">
            {t('addNote')}
          </Button>
        </div>

        {/* Loading */}
        {loading && (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex gap-3">
                <div className="h-8 w-8 animate-shimmer rounded-full bg-neutral-100" />
                <div className="flex-1 space-y-1">
                  <div className="h-4 w-48 animate-shimmer rounded bg-neutral-100" />
                  <div className="h-3 w-32 animate-shimmer rounded bg-neutral-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Activities list */}
        {!loading && activities.length === 0 && (
          <EmptyState
            icon={<Clock className="h-6 w-6" />}
            title={t('empty')}
            className="py-8"
          />
        )}

        {!loading && activities.length > 0 && (
          <div className="space-y-1">
            {activities
              .filter((a) => {
                if (typeFilter === 'all') return true;
                const types = typeFilter.split(',');
                return types.includes(a.type);
              })
              .map((activity) => (
              <div
                key={activity.activityId}
                className="flex gap-3 rounded-xl p-3 transition-all duration-200 hover:bg-neutral-50"
              >
                <div
                  className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${
                    typeIconBg[activity.type] ?? 'bg-neutral-100 text-neutral-500'
                  }`}
                >
                  <ActivityIcon type={activity.type} />
                </div>
                <div className="flex-1">
                  <Typography variant="bodySm" className="font-medium text-neutral-700">
                    {activity.title}
                  </Typography>
                  {activity.description && (
                    <Typography variant="bodySm" className="mt-0.5 whitespace-pre-wrap text-neutral-500">
                      {activity.description}
                    </Typography>
                  )}
                  <Typography variant="bodyXs" className="mt-0.5 text-neutral-400">
                    {new Date(activity.createdAt).toLocaleString()}
                    {activity.userName && ` ${t('byUser', { name: activity.userName })}`}
                  </Typography>
                </div>
                {(activity.type === 'email_received' || activity.type === 'email_sent') && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleDraftReply}
                    className="flex-shrink-0"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {t('draftReply')}
                  </Button>
                )}
              </div>
            ))}

            {data?.cursor && (
              <div className="pt-2 text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  loading={loadingMore}
                  onClick={handleLoadMore}
                  className="transition-all duration-200"
                >
                  {t('loadMore')}
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>

      {showDraftModal && (
        <DraftFollowupModal
          dealId={dealId}
          threadId={emailContext.threadId}
          replyToEmail={emailContext.replyToEmail}
          replySubject={emailContext.replySubject}
          fromEmail={emailContext.fromEmail}
          inReplyTo={emailContext.inReplyTo}
          onClose={() => {
            setShowDraftModal(false);
            setEmailContext({});
          }}
          onSent={() => {
            setCursor(undefined);
            setActivities([]);
          }}
        />
      )}
    </Card>
  );
}

function ActivityIcon({ type }: { type: string }) {
  const iconClass = 'h-4 w-4';
  switch (type) {
    case 'created':
      return <Plus className={iconClass} />;
    case 'stage_changed':
      return <ArrowLeftRight className={iconClass} />;
    case 'value_updated':
      return <DollarSign className={iconClass} />;
    case 'note_added':
      return <PenSquare className={iconClass} />;
    case 'status_changed':
      return <GitBranch className={iconClass} />;
    case 'email_received':
      return <Mail className={iconClass} />;
    case 'email_sent':
      return <Send className={iconClass} />;
    case 'slack_received':
    case 'slack_sent':
      return <MessageSquare className={iconClass} />;
    case 'twitter_dm_received':
    case 'twitter_dm_sent':
    case 'linkedin_dm_received':
    case 'linkedin_dm_sent':
      return <MessageCircle className={iconClass} />;
    default:
      return <Clock className={iconClass} />;
  }
}
