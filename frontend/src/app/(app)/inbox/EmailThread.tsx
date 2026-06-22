'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { MailOpen } from 'lucide-react';
import { useGetThreadQuery, useSendEmailMutation, useUpdateEmailMutation } from '@/store/api/inboxApi';
import { useLazyListDealsQuery } from '@/store/api/dealsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { cn } from '@/lib/cn';
import DraftFollowupModal from '@/app/(app)/deals/[id]/DraftFollowupModal';
import EmailMessageCard from './EmailMessageCard';
import EmailReplyComposer from './EmailReplyComposer';
import EmailDealLinker from './EmailDealLinker';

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

  const handleCancelReply = () => {
    setShowReply(false);
    setReplyBody('');
    setReplySubject('');
    setSendError('');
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

  const replyingTo = lastMessage
    ? lastMessage.direction === 'inbound'
      ? (lastMessage.fromName || lastMessage.from)
      : lastMessage.to[0]
    : '';

  return (
    <div className="flex h-full flex-col">
      {/* Thread header */}
      <div className="border-b-2 border-neutral-200 px-6 py-3">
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
              className="rounded-full p-1.5 text-neutral-400 transition-all duration-200 hover:bg-neutral-100 hover:text-neutral-600 active:scale-95"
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
        <EmailDealLinker
          currentDealId={currentDealId}
          showDealPicker={showDealPicker}
          dealSearch={dealSearch}
          dealResults={dealResults}
          dealLoading={dealLoading}
          onSearchChange={handleDealSearch}
          onLinkDeal={handleLinkDeal}
          onUnlinkDeal={handleUnlinkDeal}
          onTogglePicker={() => setShowDealPicker(true)}
          onCancelPicker={() => {
            setShowDealPicker(false);
            setDealSearch('');
            setDealResults([]);
          }}
        />
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-6 py-4">
        {loading && (
          <div className="space-y-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 animate-shimmer rounded-full bg-neutral-100" />
                  <div className="h-4 w-32 animate-shimmer rounded-lg bg-neutral-100" />
                </div>
                <div className="ml-10 space-y-1.5">
                  <div className="h-3 w-full animate-shimmer rounded-lg bg-neutral-100" />
                  <div className="h-3 w-3/4 animate-shimmer rounded-lg bg-neutral-100" />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && messages.length === 0 && (
          <div className="flex h-full items-center justify-center">
            <Typography variant="bodySm" className="text-neutral-400">
              {t('noMessages')}
            </Typography>
          </div>
        )}

        {!loading &&
          messages.map((msg, idx) => (
            <EmailMessageCard
              key={msg.emailId}
              msg={msg}
              idx={idx}
              t={t}
            />
          ))}

        <div ref={messagesEndRef} />
      </div>

      {/* Reply composer */}
      {showReply && (
        <EmailReplyComposer
          replySubject={replySubject}
          onReplySubjectChange={setReplySubject}
          replyBody={replyBody}
          onReplyBodyChange={setReplyBody}
          sendError={sendError}
          sending={sending}
          onSend={handleSendReply}
          onCancel={handleCancelReply}
          onKeyDown={handleKeyDown}
          replyingTo={replyingTo}
        />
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
