'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import DOMPurify from 'dompurify';
import { MailOpen, Paperclip, Download } from 'lucide-react';
import { useGetThreadQuery, useSendEmailMutation, useUpdateEmailMutation, useLazyGetAttachmentUrlQuery } from '@/store/api/inboxApi';
import { useLazyListDealsQuery } from '@/store/api/dealsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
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
  attachments?: {
    attachmentId: string;
    filename: string;
    contentType: string;
    size: number;
    s3Key: string;
  }[];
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
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title', 'class', 'target', 'width', 'height'],
    // M-19: Forbid 'style' attribute to prevent CSS-based attacks (e.g. data exfiltration)
    FORBID_ATTR: ['style'],
    ALLOW_DATA_ATTR: false,
    ADD_ATTR: ['target'],
  });
}

function AttachmentPill({ emailId, attachment }: { emailId: string, attachment: { attachmentId: string; filename: string; size: number } }) {
  const [getAttachmentUrl] = useLazyGetAttachmentUrlQuery();
  
  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      const res = await getAttachmentUrl({ emailId, attachmentId: attachment.attachmentId }).unwrap();
      if (res?.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
    } catch {
      console.warn('Failed to load attachment URL');
    }
  };

  const kb = Math.round(attachment.size / 1024);
  return (
    <button
      onClick={handleDownload}
      className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 shadow-sm transition-colors hover:bg-slate-50 cursor-pointer"
    >
      <Paperclip className="h-4 w-4 text-slate-400" />
      <span className="max-w-[200px] truncate font-medium">{attachment.filename}</span>
      <span className="text-xs text-slate-400">({kb} KB)</span>
      <Download className="ml-1 h-3.5 w-3.5 text-slate-400" />
    </button>
  );
}

export default function EmailThread({
  threadId,
  selectedEmail,
  onEmailSent,
  onMarkUnread,
  onDealLinked,
}: EmailThreadProps) {
  const t = useTranslations('inbox.thread');

  const [showReply, setShowReply] = useState(false);
  const [replySubject, setReplySubject] = useState('');
  const [replyBody, setReplyBody] = useState('');
  const [sendError, setSendError] = useState('');

  // Deal linking state
  const [showDealPicker, setShowDealPicker] = useState(false);
  const [dealSearch, setDealSearch] = useState('');
  const [dealResults, setDealResults] = useState<Deal[]>([]);
  const [currentDealId, setCurrentDealId] = useState<string | undefined>(selectedEmail.dealId);
  const [showDraftModal, setShowDraftModal] = useState(false);
  const dealSearchRef = useRef<ReturnType<typeof setTimeout>>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: threadData, isLoading: loading, refetch: refetchThread } = useGetThreadQuery(threadId);
  const [sendEmail, { isLoading: sending }] = useSendEmailMutation();
  const [updateEmail] = useUpdateEmailMutation();
  const [triggerDealSearch, { isFetching: dealLoading }] = useLazyListDealsQuery();

  // Map RTK thread emails to local shape
  const messages: ThreadEmail[] = (threadData?.emails ?? []).map((e) => ({
    emailId: e.emailId,
    threadId,
    from: e.from ?? '',
    fromName: e.fromName,
    to: e.to ?? [],
    subject: e.subject,
    bodyText: e.bodyText,
    bodyHtml: e.bodyHtml,
    snippet: e.snippet ?? '',
    direction: e.direction ?? 'inbound',
    isRead: e.isRead,
    dealId: e.dealId,
    messageId: '',
    integrationEmail: selectedEmail.integrationEmail,
    receivedAt: e.receivedAt,
    attachments: e.attachments,
  }));

  useEffect(() => {
    setShowReply(false);
    setReplyBody('');
    setReplySubject('');
    setSendError('');
    setShowDealPicker(false);
    setCurrentDealId(selectedEmail.dealId);
  }, [threadId, selectedEmail.dealId]);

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
    setSendError('');

    const replyTo = lastMessage.direction === 'inbound' ? lastMessage.from : lastMessage.to[0];
    if (!replyTo) return;

    try {
      await sendEmail({
        to: replyTo,
        subject: replySubject,
        html: replyBody
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/\n/g, '<br>'),
        fromEmail: selectedEmail.integrationEmail,
        inReplyTo: lastMessage.messageId,
      }).unwrap();
      setReplyBody('');
      setReplySubject('');
      setShowReply(false);
      // Reload thread to show the sent message
      refetchThread();
      onEmailSent();
    } catch {
      setSendError(t('sendError'));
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
      const result = await triggerDealSearch({ q: value, limit: 5 });
      if (result.data) {
        setDealResults(
          result.data.deals.map((d) => ({
            dealId: d.dealId,
            name: d.name,
            stage: d.stage,
            stageName: d.stageName,
          })),
        );
      } else {
        setDealResults([]);
      }
    }, 250);
  };

  const handleLinkDeal = async (dealId: string) => {
    try {
      await updateEmail({ emailId: selectedEmail.emailId, dealId }).unwrap();
      setCurrentDealId(dealId);
      setShowDealPicker(false);
      setDealSearch('');
      setDealResults([]);
      onDealLinked(selectedEmail.emailId, dealId);
    } catch {
      // M-7: Surface link error to user
      setSendError(t('linkError'));
    }
  };

  const handleUnlinkDeal = async () => {
    try {
      await updateEmail({ emailId: selectedEmail.emailId, dealId: null }).unwrap();
      setCurrentDealId(undefined);
      onDealLinked(selectedEmail.emailId, null);
    } catch {
      // M-7: Surface unlink error to user
      setSendError(t('unlinkError'));
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* Thread header */}
      <div className="border-b-2 border-slate-200 px-6 py-3">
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
              className="rounded-lg p-1.5 text-slate-400 transition-all duration-200 hover:bg-slate-100 hover:text-slate-600 active:scale-95"
              onClick={() => onMarkUnread(selectedEmail.emailId)}
              title={t('markUnread')}
            >
              <MailOpen className="h-4 w-4" />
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
              <Badge variant="primary" size="sm">
                {t('linkedToDeal')}
              </Badge>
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
                    <div className="absolute left-0 top-8 z-10 w-64 rounded-xl border-2 border-slate-200 bg-white shadow-lg animate-scale-in">
                      {dealLoading && (
                        <Typography variant="bodyXs" as="div" className="px-3 py-2 text-slate-400">{t('searching')}</Typography>
                      )}
                      {dealResults.map((deal) => (
                        <button
                          key={deal.dealId}
                          className="w-full px-3 py-2 text-left text-sm transition-all duration-200 hover:bg-slate-50"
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
                  <div className="h-8 w-8 animate-shimmer rounded-full bg-slate-100" />
                  <div className="h-4 w-32 animate-shimmer rounded-lg bg-slate-100" />
                </div>
                <div className="ml-10 space-y-1.5">
                  <div className="h-3 w-full animate-shimmer rounded-lg bg-slate-100" />
                  <div className="h-3 w-3/4 animate-shimmer rounded-lg bg-slate-100" />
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
          messages.map((msg, idx) => {
            const isOutbound = msg.direction === 'outbound';
            const initial = (msg.fromName?.[0] || msg.from[0] || '?').toUpperCase();
            const isFirst = idx === 0;

            return (
              <div
                key={msg.emailId}
                className={cn('mb-6 animate-fade-in-up', isOutbound && 'pl-8')}
                style={{ animationDelay: `${idx * 60}ms` }}
              >
                {/* Thread separator */}
                {!isFirst && (
                  <div className="mb-4 flex items-center gap-3">
                    <div className="h-px flex-1 bg-slate-100" />
                    <span className="text-[10px] font-medium text-slate-300 uppercase tracking-wide">reply</span>
                    <div className="h-px flex-1 bg-slate-100" />
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      'flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-xs font-medium transition-all duration-200',
                      isOutbound
                        ? 'bg-gradient-to-br from-accent-400 to-accent-600 text-white shadow-sm'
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
                {msg.attachments && msg.attachments.length > 0 && (
                  <div className="ml-10 mt-3 flex flex-wrap gap-2">
                    {msg.attachments.map((att) => (
                      <AttachmentPill key={att.attachmentId} emailId={msg.emailId} attachment={att} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

        <div ref={messagesEndRef} />
      </div>

      {/* Reply composer */}
      {showReply && (
        <div className="border-t-2 border-slate-200 p-4">
          <div className="rounded-xl border-2 border-slate-200 bg-white">
            <div className="border-b-2 border-slate-100 px-3 py-2">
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
              className="w-full resize-none border-0 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 transition-all duration-200 focus:outline-none"
              rows={4}
              placeholder={t('composerPlaceholder')}
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
              onKeyDown={handleKeyDown}
              autoFocus
            />
            {sendError && (
              <Typography variant="bodyXs" className="rounded-lg px-3 text-red-500">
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
            refetchThread();
            onEmailSent();
          }}
        />
      )}
    </div>
  );
}
