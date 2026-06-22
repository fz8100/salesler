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
import { cn } from '@/lib/cn';
import { Mail, Hash, MessageSquare, MessageCircle } from 'lucide-react';
import InboxToolbar from './InboxToolbar';
import InboxEmailList from './InboxEmailList';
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

type Filter = 'all' | 'unread' | 'linked' | 'unlinked' | 'sales';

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
    channel: activeChannel !== 'all' ? activeChannel : undefined,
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
            'flex w-full flex-col border-r border-neutral-200 md:w-80 lg:w-96',
            selectedThreadId ? 'hidden md:flex' : 'flex',
          )}
        >
          <InboxToolbar
            filterTabs={filterTabs}
            filter={filter}
            onFilterChange={handleFilterChange}
            search={search}
            onSearchChange={handleSearchChange}
            searchPlaceholder={t('searchPlaceholder')}
          />

          <InboxEmailList
            emails={emails}
            loading={loading}
            isError={isError}
            search={search}
            selectedThreadId={selectedThreadId}
            onSelectEmail={handleSelectEmail}
            activeCursor={activeCursor}
            onLoadMore={handleLoadMore}
            loadingMore={loadingMore}
            feedbackState={feedbackState}
            onFeedback={handleFeedback}
          />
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
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-neutral-50 shadow-sm">
                  <Mail className="h-8 w-8 text-neutral-300" />
                </div>
                <Typography variant="bodySm" className="text-neutral-400">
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
