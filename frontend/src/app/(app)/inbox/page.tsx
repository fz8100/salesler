'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import { cn } from '@/lib/cn';
import EmailThread from './EmailThread';

interface Email {
  emailId: string;
  threadId: string;
  from: string;
  fromName?: string;
  to: string[];
  subject: string;
  snippet: string;
  direction: 'inbound' | 'outbound';
  isRead: boolean;
  dealId?: string;
  receivedAt: string;
  integrationEmail: string;
}

type Filter = 'all' | 'unread';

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

export default function InboxPage() {
  const t = useTranslations('inbox');
  const router = useRouter();
  const searchParams = useSearchParams();

  const [emails, setEmails] = useState<Email[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>(
    (searchParams.get('filter') as Filter) || 'all',
  );
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(
    searchParams.get('thread') || null,
  );
  const [selectedEmail, setSelectedEmail] = useState<Email | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  const loadEmails = useCallback(
    async (searchQuery: string, filterVal: Filter, append = false, nextCursor?: string) => {
      if (!append) setLoading(true);
      else setLoadingMore(true);

      try {
        const params = new URLSearchParams();
        if (searchQuery) params.set('q', searchQuery);
        if (filterVal === 'unread') params.set('unread', 'true');
        if (nextCursor) params.set('cursor', nextCursor);
        params.set('limit', '50');

        const res = await apiClient.get<{ emails: Email[]; cursor?: string }>(
          `/email?${params.toString()}`,
        );

        if (append) {
          setEmails((prev) => [...prev, ...res.emails]);
        } else {
          setEmails(res.emails);
        }
        setCursor(res.cursor);
      } catch {
        // Empty state will show
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [],
  );

  useEffect(() => {
    loadEmails('', filter);
  }, [loadEmails, filter]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadEmails(value, filter);
    }, 250);
  };

  const handleFilterChange = (f: Filter) => {
    setFilter(f);
    const params = new URLSearchParams(searchParams.toString());
    if (f === 'all') {
      params.delete('filter');
    } else {
      params.set('filter', f);
    }
    if (selectedThreadId) params.set('thread', selectedThreadId);
    router.replace(`/inbox?${params.toString()}`);
  };

  const handleLoadMore = () => {
    if (cursor) loadEmails(search, filter, true, cursor);
  };

  const handleSelectEmail = async (email: Email) => {
    setSelectedThreadId(email.threadId);
    setSelectedEmail(email);

    const params = new URLSearchParams(searchParams.toString());
    params.set('thread', email.threadId);
    router.replace(`/inbox?${params.toString()}`);

    // Mark as read if unread
    if (!email.isRead) {
      try {
        await apiClient.patch(`/email/${email.emailId}`, { isRead: true });
        setEmails((prev) =>
          prev.map((e) =>
            e.emailId === email.emailId ? { ...e, isRead: true } : e,
          ),
        );
      } catch {
        // Silent failure for read state
      }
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
    // Refresh the list to show the sent email
    loadEmails(search, filter);
  };

  const handleMarkUnread = async (emailId: string) => {
    try {
      await apiClient.patch(`/email/${emailId}`, { isRead: false });
      setEmails((prev) =>
        prev.map((e) =>
          e.emailId === emailId ? { ...e, isRead: false } : e,
        ),
      );
    } catch {
      // Silent
    }
  };

  const unreadCount = emails.filter((e) => !e.isRead).length;

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
        <div className="flex items-center gap-3">
          {selectedThreadId && (
            <button
              className="mr-1 text-slate-400 hover:text-slate-600 md:hidden"
              onClick={handleBack}
              aria-label={t('back')}
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
              </svg>
            </button>
          )}
          <Typography variant="h1">{t('title')}</Typography>
        </div>
      </div>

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
            <div className="flex gap-1">
              <button
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  filter === 'all'
                    ? 'bg-accent-100 text-accent-700'
                    : 'text-slate-500 hover:bg-slate-100',
                )}
                onClick={() => handleFilterChange('all')}
              >
                {t('filters.all')}
              </button>
              <button
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                  filter === 'unread'
                    ? 'bg-accent-100 text-accent-700'
                    : 'text-slate-500 hover:bg-slate-100',
                )}
                onClick={() => handleFilterChange('unread')}
              >
                {t('filters.unread')}
                {unreadCount > 0 && (
                  <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>
            </div>
            <Input
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
            />
          </div>

          {/* Email list */}
          <div className="flex-1 overflow-y-auto">
            {loading && (
              <div className="space-y-0">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="border-b border-slate-50 p-4">
                    <div className="mb-2 flex justify-between">
                      <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
                      <div className="h-3 w-10 animate-pulse rounded bg-slate-100" />
                    </div>
                    <div className="mb-1 h-4 w-48 animate-pulse rounded bg-slate-100" />
                    <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            )}

            {!loading && emails.length === 0 && (
              <div className="flex flex-col items-center justify-center p-8 text-center">
                <svg className="mb-3 h-12 w-12 text-slate-300" fill="none" viewBox="0 0 24 24" strokeWidth={1} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
                </svg>
                <Typography variant="h4" className="text-slate-400">
                  {search ? t('noResults') : t('emptyState.title')}
                </Typography>
                <Typography variant="bodySm" className="mt-1 text-slate-400">
                  {search ? '' : t('emptyState.description')}
                </Typography>
              </div>
            )}

            {!loading &&
              emails.map((email) => (
                <button
                  key={email.emailId}
                  className={cn(
                    'w-full border-b border-slate-100 px-4 py-3 text-left transition-colors hover:bg-slate-50',
                    selectedThreadId === email.threadId && 'bg-accent-50',
                    !email.isRead && 'bg-blue-50/50',
                  )}
                  onClick={() => handleSelectEmail(email)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {!email.isRead && (
                          <span className="inline-block h-2 w-2 flex-shrink-0 rounded-full bg-accent-500" />
                        )}
                        <span
                          className={cn(
                            'truncate text-sm',
                            !email.isRead ? 'font-semibold text-slate-900' : 'text-slate-700',
                          )}
                        >
                          {senderDisplay(email)}
                        </span>
                      </div>
                      <p
                        className={cn(
                          'mt-0.5 truncate text-sm',
                          !email.isRead ? 'font-medium text-slate-800' : 'text-slate-600',
                        )}
                      >
                        {email.subject}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {email.snippet}
                      </p>
                    </div>
                    <div className="flex flex-shrink-0 flex-col items-end gap-1">
                      <span className="text-xs text-slate-400">
                        {formatRelativeTime(email.receivedAt)}
                      </span>
                      {email.dealId && (
                        <span className="rounded bg-accent-50 px-1.5 py-0.5 text-[10px] font-medium text-accent-600">
                          Deal
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}

            {!loading && cursor && (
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
            />
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <div className="text-center">
                <svg className="mx-auto mb-3 h-16 w-16 text-slate-200" fill="none" viewBox="0 0 24 24" strokeWidth={0.75} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
                </svg>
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
