'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { cn } from '@/lib/cn';

interface ThreadEmail {
  emailId: string;
  threadId: string;
  from: string;
  fromName?: string;
  to: string[];
  cc?: string[];
  subject: string;
  bodyText?: string;
  bodyHtml?: string;
  snippet: string;
  direction: 'inbound' | 'outbound';
  isRead: boolean;
  messageId: string;
  integrationEmail: string;
  receivedAt: string;
}

interface EmailThreadProps {
  threadId: string;
  selectedEmail: {
    emailId: string;
    subject: string;
    from: string;
    fromName?: string;
    integrationEmail: string;
  };
  onEmailSent: () => void;
  onMarkUnread: (emailId: string) => void;
}

function formatDateTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDay = Math.floor(diffMs / 86400000);

  const timeStr = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  if (diffDay === 0) return `Today at ${timeStr}`;
  if (diffDay === 1) return `Yesterday at ${timeStr}`;
  if (diffDay < 7) {
    return `${date.toLocaleDateString(undefined, { weekday: 'long' })} at ${timeStr}`;
  }
  return `${date.toLocaleDateString()} ${timeStr}`;
}

export default function EmailThread({
  threadId,
  selectedEmail,
  onEmailSent,
  onMarkUnread,
}: EmailThreadProps) {
  const t = useTranslations('inbox.thread');
  const [messages, setMessages] = useState<ThreadEmail[]>([]);
  const [loading, setLoading] = useState(true);
  const [showReply, setShowReply] = useState(false);
  const [replyHtml, setReplyHtml] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setShowReply(false);
    setReplyHtml('');
    setSendError('');

    apiClient
      .get<{ emails: ThreadEmail[] }>(`/email/threads/${threadId}`)
      .then((res) => {
        if (!cancelled) {
          setMessages(res.emails);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMessages([]);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [threadId]);

  useEffect(() => {
    if (!loading && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [loading, messages.length]);

  const lastMessage = messages[messages.length - 1];

  const handleSendReply = async () => {
    if (!replyHtml.trim() || !lastMessage) return;
    setSending(true);
    setSendError('');

    const replyTo = lastMessage.direction === 'inbound' ? lastMessage.from : lastMessage.to[0];
    if (!replyTo) return;

    try {
      await apiClient.post('/email/send', {
        to: replyTo,
        subject: lastMessage.subject.startsWith('Re:')
          ? lastMessage.subject
          : `Re: ${lastMessage.subject}`,
        html: replyHtml.replace(/\n/g, '<br>'),
        fromEmail: selectedEmail.integrationEmail,
        inReplyTo: lastMessage.messageId,
      });
      setReplyHtml('');
      setShowReply(false);
      onEmailSent();
    } catch {
      setSendError(t('sendError'));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSendReply();
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Thread header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3">
        <div className="min-w-0 flex-1">
          <Typography variant="h3" truncate>
            {selectedEmail.subject}
          </Typography>
          <Typography variant="caption" className="mt-0.5">
            {selectedEmail.fromName || selectedEmail.from}
            {messages.length > 1 && ` (${messages.length} ${t('messageCount')})`}
          </Typography>
        </div>
        <div className="ml-3 flex items-center gap-2">
          <button
            className="rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
            onClick={() => onMarkUnread(selectedEmail.emailId)}
            title={t('markUnread')}
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />
            </svg>
          </button>
          {!showReply && (
            <Button size="sm" onClick={() => setShowReply(true)}>
              {t('reply')}
            </Button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {loading && (
          <div className="space-y-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 animate-pulse rounded-full bg-slate-100" />
                  <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="ml-10 space-y-1.5">
                  <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-3/4 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <Typography variant="bodySm" className="text-slate-400">
              {t('noMessages')}
            </Typography>
          </div>
        )}

        {!loading &&
          messages.map((msg) => {
            const isOutbound = msg.direction === 'outbound';
            const initial = (msg.fromName?.[0] || msg.from[0] || '?').toUpperCase();

            return (
              <div
                key={msg.emailId}
                className={cn('mb-6', isOutbound && 'pl-8')}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-medium',
                      isOutbound
                        ? 'bg-accent-100 text-accent-700'
                        : 'bg-slate-100 text-slate-600',
                    )}
                  >
                    {initial}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="text-sm font-medium text-slate-900">
                      {isOutbound ? t('you') : (msg.fromName || msg.from)}
                    </span>
                    <span className="ml-2 text-xs text-slate-400">
                      {formatDateTime(msg.receivedAt)}
                    </span>
                  </div>
                </div>
                <div className="ml-10 mt-2">
                  {msg.bodyHtml ? (
                    <div
                      className="prose prose-sm max-w-none text-slate-700 [&_img]:max-w-full"
                      dangerouslySetInnerHTML={{ __html: msg.bodyHtml }}
                    />
                  ) : (
                    <div className="whitespace-pre-wrap text-sm text-slate-700">
                      {msg.bodyText || msg.snippet}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

        <div ref={messagesEndRef} />
      </div>

      {/* Reply composer */}
      {showReply && (
        <div className="border-t border-slate-200 p-4">
          <div className="rounded-lg border border-slate-200 bg-white">
            <div className="px-3 py-2">
              <Typography variant="caption">
                {t('replyingTo')}{' '}
                {lastMessage?.direction === 'inbound'
                  ? (lastMessage?.fromName || lastMessage?.from)
                  : lastMessage?.to[0]}
              </Typography>
            </div>
            <textarea
              className="w-full resize-none border-0 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
              rows={4}
              placeholder={t('composerPlaceholder')}
              value={replyHtml}
              onChange={(e) => setReplyHtml(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
            />
            {sendError && (
              <Typography variant="bodyXs" className="px-3 text-red-500">
                {sendError}
              </Typography>
            )}
            <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2">
              <Typography variant="caption">{t('sendHint')}</Typography>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setShowReply(false);
                    setReplyHtml('');
                    setSendError('');
                  }}
                >
                  {t('cancel')}
                </Button>
                <Button
                  size="sm"
                  loading={sending}
                  disabled={!replyHtml.trim()}
                  onClick={handleSendReply}
                >
                  {t('send')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
