'use client';

import { useTranslations } from 'next-intl';
import { Mail, MessageSquare, MessageCircle, ThumbsUp, ThumbsDown, Hash } from 'lucide-react';
import Typography from '@/components/Typography';
import Badge from '@/components/Badge';
import Button from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import { cn } from '@/lib/cn';

type InboxChannel = 'email' | 'slack' | 'twitter_dm' | 'linkedin_dm';

export interface Email {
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

interface InboxEmailListProps {
  emails: Email[];
  loading: boolean;
  isError: boolean;
  search: string;
  selectedThreadId: string | null;
  onSelectEmail: (email: Email) => void;
  activeCursor: string | undefined;
  onLoadMore: () => void;
  loadingMore: boolean;
  feedbackState: Record<string, 'sales' | 'not_sales' | 'pending'>;
  onFeedback: (emailId: string, correctedClass: 'sales' | 'not_sales', e: React.MouseEvent) => void;
}

export default function InboxEmailList({
  emails,
  loading,
  isError,
  search,
  selectedThreadId,
  onSelectEmail,
  activeCursor,
  onLoadMore,
  loadingMore,
  feedbackState,
  onFeedback,
}: InboxEmailListProps) {
  const t = useTranslations('inbox');

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      {loading && (
        <div className="space-y-0">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex gap-3 border-b border-neutral-50 px-4 py-3">
              <div className="h-9 w-9 flex-shrink-0 animate-shimmer rounded-full bg-neutral-100" />
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 h-4 w-28 animate-shimmer rounded-lg bg-neutral-100" />
                <div className="mb-1 h-3.5 w-48 animate-shimmer rounded-lg bg-neutral-100" />
                <div className="h-3 w-full animate-shimmer rounded-lg bg-neutral-100" />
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
              'w-full border-b border-neutral-100 px-4 py-3 text-left transition-all duration-200 hover:bg-neutral-50',
              selectedThreadId === email.threadId && 'border-l-2 border-l-primary-500 bg-primary-50',
              !email.isRead && selectedThreadId !== email.threadId && 'bg-blue-50/50',
            )}
            onClick={() => onSelectEmail(email)}
          >
            <div className="flex items-start gap-3">
              {/* Avatar with channel icon */}
              <div className="relative flex-shrink-0">
                <div
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-full text-xs font-medium shadow-sm transition-all duration-200',
                    email.direction === 'outbound'
                      ? 'bg-gradient-to-br from-primary-400 to-primary-600 text-white'
                      : 'bg-neutral-100 text-neutral-600',
                  )}
                >
                  {senderInitial(email)}
                </div>
                <div className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white shadow-sm">
                  <ChannelIcon channel={email.channel} />
                </div>
              </div>

              {/* Content */}
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {!email.isRead && (
                      <span className="inline-block h-2 w-2 flex-shrink-0 rounded-full bg-primary-500 shadow-sm" />
                    )}
                    <Typography
                      variant="bodySm"
                      as="span"
                      truncate
                      className={cn(
                        !email.isRead ? 'font-semibold text-neutral-900' : 'text-neutral-700',
                      )}
                    >
                      {senderDisplay(email)}
                    </Typography>
                  </div>
                  <Typography variant="bodyXs" as="span" className="flex-shrink-0 text-neutral-400">
                    {formatRelativeTime(email.receivedAt)}
                  </Typography>
                </div>
                <Typography
                  variant="bodySm"
                  as="p"
                  truncate
                  className={cn(
                    'mt-0.5',
                    !email.isRead ? 'font-medium text-neutral-800' : 'text-neutral-600',
                  )}
                >
                  {email.subject}
                </Typography>
                <div className="mt-0.5 flex items-center gap-2">
                  <Typography variant="bodyXs" as="p" truncate className="min-w-0 flex-1 text-neutral-400">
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
                        <span
                          role="button"
                          tabIndex={0}
                          aria-disabled={feedbackState[email.emailId] === 'pending'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onFeedback(email.emailId, 'sales', e);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.stopPropagation();
                              onFeedback(email.emailId, 'sales', e as unknown as React.MouseEvent);
                            }
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-all duration-200 cursor-pointer',
                            email.isSalesEmail
                              ? 'border-primary-200 bg-primary-50 text-primary-700 hover:bg-primary-100'
                              : 'border-neutral-200 bg-white text-neutral-500 hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700',
                            feedbackState[email.emailId] === 'pending' && 'opacity-50',
                          )}
                          title={t('feedback.markSales')}
                        >
                          <ThumbsUp className="h-2.5 w-2.5" />
                          {t('feedback.markSales')}
                        </span>
                        <span
                          role="button"
                          tabIndex={0}
                          aria-disabled={feedbackState[email.emailId] === 'pending'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onFeedback(email.emailId, 'not_sales', e);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.stopPropagation();
                              onFeedback(email.emailId, 'not_sales', e as unknown as React.MouseEvent);
                            }
                          }}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-all duration-200 cursor-pointer',
                            email.isSalesEmail === false
                              ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                              : 'border-neutral-200 bg-white text-neutral-500 hover:border-red-300 hover:bg-red-50 hover:text-red-700',
                            feedbackState[email.emailId] === 'pending' && 'opacity-50',
                          )}
                          title={t('feedback.markNotSales')}
                        >
                          <ThumbsDown className="h-2.5 w-2.5" />
                          {t('feedback.markNotSales')}
                        </span>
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
          <Button variant="ghost" size="sm" loading={loadingMore} onClick={onLoadMore}>
            {t('loadMore')}
          </Button>
        </div>
      )}
    </div>
  );
}
