'use client';

import { useState, useRef, useMemo, useCallback } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useRealtime } from '@/hooks/useRealtime';
import { useSetPageHeader, type PageHeaderTab } from '@/contexts/PageHeaderContext';
import {
  useListEmailsQuery,
  useLazyListEmailsQuery,
  useUpdateEmailMutation,
  useSubmitClassificationFeedbackMutation,
} from '@/store/api/inboxApi';
import { inboxApi } from '@/store/api/inboxApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import Tabs from '@/components/Tabs';
import { cn } from '@/lib/cn';
import { Mail, Search, MessageSquare, MessageCircle, ThumbsUp, ThumbsDown, Hash } from 'lucide-react';
import EmailThread from './EmailThread';

type InboxChannel = 'email' | 'slack' | 'twitter_dm' | 'linkedin_dm';
type ChannelFilter = 'all' | InboxChannel;

interface Email {
  emailId: string;
  threadId: string;
  from: string;
  fromName?: string;
  to: string[];
  subject: string;
  snippet: string;
  direction: 'inbound' | 'outbound';
  channel: InboxChannel;
  isRead: boolean;
  isSalesEmail?: boolean;
  dealId?: string;
  dealName?: string;
  receivedAt: string;
  integrationEmail: string;
}

function ChannelIcon({ channel, className }: { channel: InboxChannel; className?: string }) {
  const iconClass = className ?? 'h-2.5 w-2.5';
  switch (channel) {
    case 'slack': return <Hash className={cn(iconClass, 'text-purple-600')} />;
    case 'twitter_dm': return <MessageCircle className={cn(iconClass, 'text-sky-500')} />;
    case 'linkedin_dm': return <MessageSquare className={cn(iconClass, 'text-blue-600')} />;
    default: return <Mail className={cn(iconClass, 'text-red-500')} />;
  }
}

type Filter = 'all' | 'unread' | 'linked' | 'unlinked' | 'sales';

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  if (diffHr < 24) return `${diffHr}h`;
  if (diffDay < 7) return `${diffDay}d`;
  return date.toLocaleDateString();
}

function senderDisplay(email: Email): string {
  if (email.direction === 'outbound') {
    const toAddr = email.to[0] ?? '';
    return `To: ${toAddr}`;
  }
  return email.fromName || email.from;
}

function senderInitial(email: Email): string {
  if (email.direction === 'outbound') return 'Y';
  if (email.fromName) return email.fromName[0]!.toUpperCase();
  return (email.from[0] ?? '?').toUpperCase();
}

export default function InboxPage() {
  const t = useTranslations('inbox');
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();

  // State
  const channelFromUrl = searchParams.get('channel') as ChannelFilter | null;
  const [activeChannel, setActiveChannel] = useState<ChannelFilter>(channelFromUrl ?? 'all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [filter, setFilter] = useState<Filter>(
    (searchParams.get('filter') as Filter) || 'all',
  );
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    searchParams.get('thread') || null,
  );
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const [extraEmails, setExtraEmails] = useState<Email[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  // Channel tabs in top header
  const activeTabRef = useRef(activeChannel);
  activeTabRef.current = activeChannel;

  const handleChannelChange = useCallback((tabId: string) => {
    if (tabId === activeTabRef.current) return;
    const channel = tabId as ChannelFilter;
    setActiveChannel(channel);
    setExtraEmails([]);
    setCursor(undefined);
    const params = new URLSearchParams(searchParams.toString());
    if (channel === 'all') {
      params.delete('channel');
    } else {
      params.set('channel', channel);
    }
    router.replace(`/inbox?${params.toString()}`, { scroll: false });
  }, [router, searchParams]);

  const channelTabs: PageHeaderTab[] = useMemo(() => [
    { id: 'all', label: t('channels.all'), icon: <Mail className="h-4 w-4" /> },
    { id: 'email', label: t('channels.email'), icon: <Mail className="h-4 w-4" /> },
    { id: 'slack', label: t('channels.slack'), icon: <Hash className="h-4 w-4" /> },
    { id: 'twitter_dm', label: t('channels.twitter_dm'), icon: <MessageCircle className="h-4 w-4" /> },
    { id: 'linkedin_dm', label: t('channels.linkedin_dm'), icon: <MessageSquare className="h-4 w-4" /> },
  ], [t]);

  useSetPageHeader({
    title: t('title'),
    tabs: channelTabs,
    activeTab: activeChannel,
    onTabChange: handleChannelChange,
  });

  // S9.01 fix: Send individual boolean params matching backend schema
  const filterParams = (() => {
    switch (filter) {
      case 'unread': return { unread: true as const };
      case 'linked': return { linked: true as const };
      case 'unlinked': return { linked: false as const };
      case 'sales': return { isSalesEmail: true as const };
      default: return {};
    }
  })();

  const { data, isLoading: loading, isError } = useListEmailsQuery({
    q: debouncedSearch || undefined,
    ...filterParams,
    limit: 25,
  });

  const [triggerLoadMore, { isFetching: loadingMore }] = useLazyListEmailsQuery();
  const [updateEmail] = useUpdateEmailMutation();
  const [submitFeedback] = useSubmitClassificationFeedbackMutation();
  const [feedbackState, setFeedbackState] = useState<Record<string, 'sales' | 'not_sales' | 'pending'>>({});

  const allEmails: Email[] = [
    ...(data?.emails ?? []).map((e) => ({
      emailId: e.emailId,
      threadId: e.threadId,
      from: e.from ?? '',
      fromName: e.fromName,
      to: [],
      subject: e.subject,
      snippet: e.snippet ?? '',
      direction: 'inbound' as const,
      channel: (e.channel ?? 'email') as InboxChannel,
      isRead: e.isRead,
      isSalesEmail: e.isSalesEmail,
      dealId: e.dealId,
      dealName: e.dealName,
      receivedAt: e.receivedAt,
      integrationEmail: '',
    })),
    ...extraEmails,
  ];

  // Client-side channel filtering
  const emails = activeChannel === 'all'
    ? allEmails
    : allEmails.filter((e) => e.channel === activeChannel);

  const activeCursor = cursor ?? data?.cursor;

  // Subscribe to real-time email events for this workspace
  const user = useAppSelector((s) => s.auth.user);
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';
  useRealtime(realtimeChannel, (msg) => {
    if (msg.type === 'email.received' || msg.type === 'dm.received' || msg.type === 'slack.message_received') {
      dispatch(inboxApi.util.invalidateTags(['Emails']));
    }
  });

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(value);
      setExtraEmails([]);
      setCursor(undefined);
    }, 250);
  };

  const handleFilterChange = (f: Filter) => {
    setFilter(f);
    setExtraEmails([]);
    setCursor(undefined);
    const params = new URLSearchParams(searchParams.toString());
    if (f === 'all') {
      params.delete('filter');
    } else {
      params.set('filter', f);
    }
    if (selectedThreadId) params.set('thread', selectedThreadId);
    router.replace(`/inbox?${params.toString()}`);
  };

  const handleLoadMore = async () => {
    if (!activeCursor) return;
    const result = await triggerLoadMore({
      q: debouncedSearch || undefined,
      ...filterParams,
      cursor: activeCursor,
      limit: 25,
    });
    if (result.data) {
      const newEmails = result.data.emails.map((e) => ({
        emailId: e.emailId,
        threadId: e.threadId,
        from: e.from ?? '',
        fromName: e.fromName,
        to: [],
        subject: e.subject,
        snippet: e.snippet ?? '',
        direction: 'inbound' as const,
        channel: (e.channel ?? 'email') as InboxChannel,
        isRead: e.isRead,
        isSalesEmail: e.isSalesEmail,
        dealId: e.dealId,
        dealName: e.dealName,
        receivedAt: e.receivedAt,
        integrationEmail: '',
      }));
      setExtraEmails((prev) => [...prev, ...newEmails]);
      setCursor(result.data.cursor);
    }
  };

  const handleSelectEmail = async (email: Email) => {
    setSelectedThreadId(email.threadId);
    setSelectedEmail(email);

    const params = new URLSearchParams(searchParams.toString());
    params.set('thread', email.threadId);
    router.replace(`/inbox?${params.toString()}`);

    // Mark as read if unread
    if (!email.isRead) {
      await updateEmail({ emailId: email.emailId, isRead: true }).catch(() => {});
    }
  };

  const handleBack = () => {
    setSelectedThreadId(null);
    setSelectedEmail(null);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('thread');
    router.replace(`/inbox?${params.toString()}`);
  };

  const handleEmailSent = () => {
    dispatch(inboxApi.util.invalidateTags(['Emails']));
  };

  const handleMarkUnread = async (emailId: string) => {
    await updateEmail({ emailId, isRead: false }).catch(() => {});
  };

  const handleDealLinked = (_emailId: string, _dealId: string | null) => {
    dispatch(inboxApi.util.invalidateTags(['Emails']));
  };

  const handleFeedback = async (emailId: string, correctedClass: 'sales' | 'not_sales', e: React.MouseEvent) => {
    e.stopPropagation();
    setFeedbackState((prev) => ({ ...prev, [emailId]: 'pending' }));
    try {
      await submitFeedback({ emailId, correctedClass }).unwrap();
      setFeedbackState((prev) => ({ ...prev, [emailId]: correctedClass }));
    } catch {
      setFeedbackState((prev) => {
        const next = { ...prev };
        delete next[emailId];
        return next;
      });
    }
  };

  const unreadCount = emails.filter((e) => !e.isRead).length;

  const filterTabs = [
    { label: t('filters.all'), value: 'all' as const },
    { label: t('filters.unread'), value: 'unread' as const, badge: unreadCount > 0 ? String(unreadCount) : undefined },
    { label: t('filters.sales'), value: 'sales' as const },
    { label: t('filters.linked'), value: 'linked' as const },
    { label: t('filters.unlinked'), value: 'unlinked' as const },
  ];

  return (
    <div className="flex h-full flex-col">
      {/* Main content: two-column */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left: email list */}
        <div
          className={cn(
            'flex w-full flex-col border-r border-slate-200 md:w-80 lg:w-96',
            selectedThreadId ? 'hidden md:flex' : 'flex',
          )}
        >
          {/* Filters + Search */}
          <div className="space-y-3 border-b border-slate-200 p-3">
            <Tabs
              tabs={filterTabs}
              value={filter}
              onChange={(v) => handleFilterChange(v as Filter)}
              variant="pills"
            />
            <Input
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
              leftIcon={<Search className="h-4 w-4" />}
              onClear={search ? () => handleSearchChange('') : undefined}
            />
          </div>

          {/* Email list */}
          <div className="flex-1 overflow-y-auto custom-scrollbar">
            {loading && (
              <div className="space-y-0">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex gap-3 border-b border-slate-50 px-4 py-3">
                    <div className="h-9 w-9 flex-shrink-0 animate-shimmer rounded-full bg-slate-100" />
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 h-4 w-28 animate-shimmer rounded-lg bg-slate-100" />
                      <div className="mb-1 h-3.5 w-48 animate-shimmer rounded-lg bg-slate-100" />
                      <div className="h-3 w-full animate-shimmer rounded-lg bg-slate-100" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {isError && (
              <div className="p-6">
                <EmptyState
                  icon={<Mail className="h-8 w-8" />}
                  title="Failed to load emails"
                  description="Something went wrong. Please try again later."
                />
              </div>
            )}

            {!loading && !isError && emails.length === 0 && (
              <div className="p-6">
                <EmptyState
                  icon={<Mail className="h-8 w-8" />}
                  title={search ? t('noResults') : t('emptyState.title')}
                  description={search ? undefined : t('emptyState.description')}
                />
              </div>
            )}

            {!loading &&
              emails.map((email) => (
                <button
                  key={email.emailId}
                  className={cn(
                    'w-full border-b border-slate-100 px-4 py-3 text-left transition-all duration-200 hover:bg-slate-50',
                    selectedThreadId === email.threadId && 'border-l-2 border-l-accent-500 bg-accent-50',
                    !email.isRead && selectedThreadId !== email.threadId && 'bg-blue-50/50',
                  )}
                  onClick={() => handleSelectEmail(email)}
                >
                  <div className="flex items-start gap-3">
                    {/* Avatar with channel icon */}
                    <div className="relative flex-shrink-0">
                      <div
                        className={cn(
                          'flex h-9 w-9 items-center justify-center rounded-full text-xs font-medium shadow-sm transition-all duration-200',
                          email.direction === 'outbound'
                            ? 'bg-gradient-to-br from-accent-400 to-accent-600 text-white'
                            : 'bg-slate-100 text-slate-600',
                        )}
                      >
                        {senderInitial(email)}
                      </div>
                      {/* Channel icon badge */}
                      <div className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-sm">
                        <ChannelIcon channel={email.channel} />
                      </div>
                    </div>

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          {!email.isRead && (
                            <span className="inline-block h-2 w-2 flex-shrink-0 rounded-full bg-accent-500 shadow-sm" />
                          )}
                          <Typography
                            variant="bodySm"
                            as="span"
                            truncate
                            className={cn(
                              !email.isRead ? 'font-semibold text-slate-900' : 'text-slate-700',
                            )}
                          >
                            {senderDisplay(email)}
                          </Typography>
                        </div>
                        <Typography variant="bodyXs" as="span" className="flex-shrink-0 text-slate-400">
                          {formatRelativeTime(email.receivedAt)}
                        </Typography>
                      </div>
                      <Typography
                        variant="bodySm"
                        as="p"
                        truncate
                        className={cn(
                          'mt-0.5',
                          !email.isRead ? 'font-medium text-slate-800' : 'text-slate-600',
                        )}
                      >
                        {email.subject}
                      </Typography>
                      <div className="mt-0.5 flex items-center gap-2">
                        <Typography variant="bodyXs" as="p" truncate className="min-w-0 flex-1 text-slate-400">
                          {email.snippet}
                        </Typography>
                        {email.dealId && (
                          <Badge variant="primary" size="sm">
                            {email.dealName || t('dealBadge')}
                          </Badge>
                        )}
                      </div>
                      {/* S11.09: Classification feedback buttons */}
                      {email.direction === 'inbound' && (
                        <div className="mt-1 flex items-center gap-1.5">
                          {feedbackState[email.emailId] === 'sales' || feedbackState[email.emailId] === 'not_sales' ? (
                            <Typography variant="bodyXs" as="span" className="text-emerald-500">
                              {t('feedback.submitted')}
                            </Typography>
                          ) : (
                            <>
                              <button
                                disabled={feedbackState[email.emailId] === 'pending'}
                                onClick={(e) => handleFeedback(email.emailId, 'sales', e)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-all duration-200',
                                  email.isSalesEmail
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700',
                                  feedbackState[email.emailId] === 'pending' && 'opacity-50',
                                )}
                                title={t('feedback.markSales')}
                              >
                                <ThumbsUp className="h-2.5 w-2.5" />
                                {t('feedback.markSales')}
                              </button>
                              <button
                                disabled={feedbackState[email.emailId] === 'pending'}
                                onClick={(e) => handleFeedback(email.emailId, 'not_sales', e)}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-all duration-200',
                                  email.isSalesEmail === false
                                    ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                                    : 'border-slate-200 bg-white text-slate-500 hover:border-red-300 hover:bg-red-50 hover:text-red-700',
                                  feedbackState[email.emailId] === 'pending' && 'opacity-50',
                                )}
                                title={t('feedback.markNotSales')}
                              >
                                <ThumbsDown className="h-2.5 w-2.5" />
                                {t('feedback.markNotSales')}
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </button>
              ))}

            {!loading && activeCursor && (
              <div className="p-3 text-center">
                <Button variant="ghost" size="sm" loading={loadingMore} onClick={handleLoadMore}>
                  {t('loadMore')}
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Right: thread view */}
        <div
          className={cn(
            'flex-1',
            selectedThreadId ? 'flex flex-col' : 'hidden md:flex md:flex-col',
          )}
        >
          {selectedThreadId && selectedEmail ? (
            <EmailThread
              threadId={selectedThreadId}
              selectedEmail={selectedEmail}
              onEmailSent={handleEmailSent}
              onMarkUnread={handleMarkUnread}
              onDealLinked={handleDealLinked}
            />
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <div className="text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-50 shadow-sm">
                  <Mail className="h-8 w-8 text-slate-300" />
                </div>
                <Typography variant="bodySm" className="text-slate-400">
                  {t('selectThread')}
                </Typography>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
