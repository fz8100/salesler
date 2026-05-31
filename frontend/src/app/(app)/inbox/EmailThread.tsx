'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import DOMPurify from 'dompurify';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import { cn } from '@/lib/cn';
import DraftFollowupModal from '@/app/(app)/deals/[id]/DraftFollowupModal';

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
  dealId?: string;
  messageId: string;
  integrationEmail: string;
  receivedAt: string;
}

interface Deal {
  dealId: string;
  name: string;
  stage: string;
  stageName: string;
}

interface EmailThreadProps {
  threadId: string;
  selectedEmail: {
    emailId: string;
    subject: string;
    from: string;
    fromName?: string;
    integrationEmail: string;
    dealId?: string;
  };
  onEmailSent: () => void;
  onMarkUnread: (emailId: string) => void;
  onDealLinked: (emailId: string, dealId: string | null) => void;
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

function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'a', 'b', 'i', 'u', 'em', 'strong', 'p', 'br', 'div', 'span',
      'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'td', 'th',
      'img', 'hr', 'sup', 'sub', 'small',
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'style', 'target', 'width', 'height'],
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ['target'],
  });
}

export default function EmailThread({
  threadId,
  selectedEmail,
  onEmailSent,
  onMarkUnread,
  onDealLinked,
}: EmailThreadProps) {
  const t = useTranslations('inbox.thread');
  const [messages, setMessages] = useState<ThreadEmail[]>([]);
  const [loading, setLoading] = useState(true);
  const [showReply, setShowReply] = useState(false);
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');

  // Deal linking state
  const [showDealPicker, setShowDealPicker] = useState(false);
  const [dealSearch, setDealSearch] = useState('');
  const [dealResults, setDealResults] = useState<Deal[]>([]);
  const [dealLoading, setDealLoading] = useState(false);
  const [currentDealId, setCurrentDealId] = useState<string | undefined>(selectedEmail.dealId);
  const [showDraftModal, setShowDraftModal] = useState(false);
  const dealSearchRef = useRef<ReturnType<typeof setTimeout>>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadThread = useCallback(() => {
    setLoading(true);
    apiClient
      .get<{ emails: ThreadEmail[] }>(`/email/threads/${threadId}`)
      .then((res) => {
        setMessages(res.emails);
        setLoading(false);
      })
      .catch(() => {
        setMessages([]);
        setLoading(false);
      });
  }, [threadId]);

  useEffect(() => {
    setShowReply(false);
    setReplyBody('');
    setReplySubject('');
    setSendError('');
    setShowDealPicker(false);
    setCurrentDealId(selectedEmail.dealId);
    loadThread();
  }, [threadId, loadThread, selectedEmail.dealId]);

  useEffect(() => {
    if (!loading && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [loading, messages.length]);

  const lastMessage = messages[messages.length - 1];

  const handleOpenReply = () => {
    if (lastMessage) {
      setReplySubject(
        lastMessage.subject.startsWith('Re:')
          ? lastMessage.subject
          : `Re: ${lastMessage.subject}`,
      );
    }
    setShowReply(true);
  };

  const handleSendReply = async () => {
    if (!replyBody.trim() || !lastMessage) return;
    setSending(true);
    setSendError('');

    const replyTo = lastMessage.direction === 'inbound' ? lastMessage.from : lastMessage.to[0];
    if (!replyTo) return;

    try {
      await apiClient.post('/email/send', {
        to: replyTo,
        subject: replySubject,
        html: replyBody.replace(/\n/g, '<br>'),
        fromEmail: selectedEmail.integrationEmail,
        inReplyTo: lastMessage.messageId,
      });
      setReplyBody('');
      setReplySubject('');
      setShowReply(false);
      // Reload thread to show the sent message
      loadThread();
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

  // Deal search
  const handleDealSearch = (value: string) => {
    setDealSearch(value);
    if (dealSearchRef.current) clearTimeout(dealSearchRef.current);
    if (!value.trim()) {
      setDealResults([]);
      return;
    }
    dealSearchRef.current = setTimeout(async () => {
      setDealLoading(true);
      try {
        const res = await apiClient.get<{ deals: Deal[] }>(
          `/deals?q=${encodeURIComponent(value)}&limit=5`,
        );
        setDealResults(res.deals);
      } catch {
        setDealResults([]);
      } finally {
        setDealLoading(false);
      }
    }, 250);
  };

  const handleLinkDeal = async (dealId: string) => {
    try {
      await apiClient.patch(`/email/${selectedEmail.emailId}`, { dealId });
      setCurrentDealId(dealId);
      setShowDealPicker(false);
      setDealSearch('');
      setDealResults([]);
      onDealLinked(selectedEmail.emailId, dealId);
    } catch {
      // Silent
    }
  };

  const handleUnlinkDeal = async () => {
    try {
      await apiClient.patch(`/email/${selectedEmail.emailId}`, { dealId: null });
      setCurrentDealId(undefined);
      onDealLinked(selectedEmail.emailId, null);
    } catch {
      // Silent
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Thread header */}
      <div className="border-b border-slate-200 px-6 py-3">
        <div className="flex items-center justify-between">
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
              <>
                <Button size="sm" variant="secondary" onClick={() => setShowDraftModal(true)}>
                  {t('aiDraft')}
                </Button>
                <Button size="sm" onClick={handleOpenReply}>
                  {t('reply')}
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Deal link section */}
        <div className="mt-2 flex items-center gap-2">
          {currentDealId ? (
            <div className="flex items-center gap-2">
              <Typography variant="bodyXs" as="span" className="rounded-full bg-accent-50 px-2.5 py-0.5 font-medium text-accent-700">
                {t('linkedToDeal')}
              </Typography>
              <button
                className="text-xs text-slate-400 hover:text-slate-600"
                onClick={handleUnlinkDeal}
              >
                {t('unlinkDeal')}
              </button>
            </div>
          ) : (
            <div className="relative">
              {showDealPicker ? (
                <div className="flex items-center gap-2">
                  <Input
                    className="h-7 w-48 text-xs"
                    placeholder={t('searchDeals')}
                    value={dealSearch}
                    onChange={(e) => handleDealSearch(e.target.value)}
                    autoFocus
                  />
                  <button
                    className="text-xs text-slate-400 hover:text-slate-600"
                    onClick={() => {
                      setShowDealPicker(false);
                      setDealSearch('');
                      setDealResults([]);
                    }}
                  >
                    {t('cancelLink')}
                  </button>
                  {(dealResults.length > 0 || dealLoading) && (
                    <div className="absolute left-0 top-8 z-10 w-64 rounded-lg border border-slate-200 bg-white shadow-lg">
                      {dealLoading && (
                        <Typography variant="bodyXs" as="div" className="px-3 py-2 text-slate-400">{t('searching')}</Typography>
                      )}
                      {dealResults.map((deal) => (
                        <button
                          key={deal.dealId}
                          className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                          onClick={() => handleLinkDeal(deal.dealId)}
                        >
                          <Typography variant="bodySm" as="span" className="font-medium">{deal.name}</Typography>
                          <Typography variant="bodyXs" as="span" className="ml-2 text-slate-400">{deal.stageName}</Typography>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <button
                  className="text-xs text-accent-600 hover:text-accent-700"
                  onClick={() => setShowDealPicker(true)}
                >
                  {t('linkToDeal')}
                </button>
              )}
            </div>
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
                    <Typography variant="bodySm" as="span" className="font-medium text-slate-900">
                      {isOutbound ? t('you') : (msg.fromName || msg.from)}
                    </Typography>
                    <Typography variant="bodyXs" as="span" className="ml-2 text-slate-400">
                      {formatDateTime(msg.receivedAt)}
                    </Typography>
                  </div>
                </div>
                <div className="ml-10 mt-2">
                  {msg.bodyHtml ? (
                    <div
                      className="prose prose-sm max-w-none text-slate-700 [&_a]:text-accent-600 [&_img]:max-w-full"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(msg.bodyHtml) }}
                    />
                  ) : (
                    <Typography variant="bodySm" as="div" className="whitespace-pre-wrap text-slate-700">
                      {msg.bodyText || msg.snippet}
                    </Typography>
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
            <div className="border-b border-slate-100 px-3 py-2">
              <Typography variant="caption" className="mb-1">
                {t('replyingTo')}{' '}
                {lastMessage?.direction === 'inbound'
                  ? (lastMessage?.fromName || lastMessage?.from)
                  : lastMessage?.to[0]}
              </Typography>
              <input
                type="text"
                className="w-full border-0 bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
                value={replySubject}
                onChange={(e) => setReplySubject(e.target.value)}
                placeholder={t('subjectPlaceholder')}
              />
            </div>
            <textarea
              className="w-full resize-none border-0 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
              rows={4}
              placeholder={t('composerPlaceholder')}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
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
                    setReplyBody('');
                    setReplySubject('');
                    setSendError('');
                  }}
                >
                  {t('cancel')}
                </Button>
                <Button
                  size="sm"
                  loading={sending}
                  disabled={!replyBody.trim()}
                  onClick={handleSendReply}
                >
                  {t('send')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AI Draft Follow-up Modal */}
      {showDraftModal && (
        <DraftFollowupModal
          threadId={threadId}
          dealId={currentDealId}
          replyToEmail={
            lastMessage?.direction === 'inbound' ? lastMessage.from : lastMessage?.to[0]
          }
          replySubject={
            lastMessage?.subject.startsWith('Re:')
              ? lastMessage.subject
              : `Re: ${lastMessage?.subject ?? ''}`
          }
          fromEmail={selectedEmail.integrationEmail}
          inReplyTo={lastMessage?.messageId}
          onClose={() => setShowDraftModal(false)}
          onSent={() => {
            loadThread();
            onEmailSent();
          }}
        />
      )}
    </div>
  );
}
