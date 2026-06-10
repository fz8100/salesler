'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslations } from 'next-intl';
import {
  X,
  AlertTriangle,
  Copy,
  Check,
  Send,
  RefreshCw,
  MessageSquare,
  Loader2,
} from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { useRealtime, type RealtimeMessage } from '@/hooks/useRealtime';
import { useDraftFollowupMutation, useRefineFollowupMutation, useLazyGetFollowupDraftQuery, useGetFollowupUsageQuery } from '@/store/api/dealsApi';
import { useGetWorkspaceQuery } from '@/store/api/settingsApi';
import { useSendEmailMutation } from '@/store/api/inboxApi';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import ResponsiveDialog from '@/components/ResponsiveDialog';

interface DraftFollowupModalProps {
  dealId?: string;
  threadId?: string;
  dealName?: string;
  contactName?: string;
  replyToEmail?: string;
  replySubject?: string;
  fromEmail?: string;
  inReplyTo?: string;
  onClose: () => void;
  onSent?: () => void;
}

type GenerationStatus = 'idle' | 'loading' | 'complete' | 'error' | 'tierLimit';
type Tone = 'formal' | 'friendly' | 'casual';
type Length = 'short' | 'medium' | 'long';
type RefineAction = 'shorter' | 'longer' | 'formal' | 'casual' | 'address_objection';

export default function DraftFollowupModal({
  dealId,
  threadId,
  replyToEmail,
  replySubject,
  fromEmail,
  inReplyTo,
  onClose,
  onSent,
}: DraftFollowupModalProps) {
  const t = useTranslations('followup');
  const user = useAppSelector((s) => s.auth.user);
  const workspaceId = user?.workspaceId ?? '';

  const { data: workspaceData } = useGetWorkspaceQuery(workspaceId, { skip: !workspaceId });
  const { data: usageData } = useGetFollowupUsageQuery();
  const [draftFollowup] = useDraftFollowupMutation();
  const [refineFollowup] = useRefineFollowupMutation();
  const [sendEmail] = useSendEmailMutation();
  const [fetchDraft] = useLazyGetFollowupDraftQuery();

  const emailSignature = workspaceData?.emailSignature ?? '';
  const defaultTone: Tone = workspaceData?.followupDefaultTone ?? 'friendly';
  const defaultLength: Length = workspaceData?.followupDefaultLength ?? 'medium';

  // Pre-emptive quota check: if remaining is 0 at modal open, show tier limit immediately
  const quotaExhausted = usageData?.remaining !== null && usageData?.remaining !== undefined && usageData.remaining <= 0;

  const [status, setStatus] = useState<GenerationStatus>('idle');
  const [draft, setDraft] = useState('');
  const [generatedDraft, setGeneratedDraft] = useState('');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [tone, setTone] = useState<Tone>(defaultTone);
  const [length, setLength] = useState<Length>(defaultLength);
  const [refining, setRefining] = useState(false);
  const [streamComplete, setStreamComplete] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showObjectionInput, setShowObjectionInput] = useState(false);
  const [objectionText, setObjectionText] = useState('');
  const [confirmAction, setConfirmAction] = useState<string | null>(null);

  // Pre-emptive tier limit: if quota is exhausted, show immediately
  useEffect(() => {
    if (quotaExhausted && status === 'idle') {
      setStatus('tierLimit');
    }
  }, [quotaExhausted, status]);

  // Track whether WebSocket has delivered any data for this draft
  const wsDeliveredRef = useRef(false);

  const startGeneration = useCallback(
    async (newTone: Tone, newLength: Length) => {
      setStatus('loading');
      setDraft('');
      setStreamComplete(false);
      setSendError('');
      wsDeliveredRef.current = false;
      try {
        const res = await draftFollowup({
          dealId,
          threadId,
          tone: newTone,
          length: newLength,
        }).unwrap();
        setDraftId(res.draftId);
      } catch (err) {
        if ((err as { status?: number }).status === 402) {
          setStatus('tierLimit');
        } else {
          setStatus('error');
        }
      }
    },
    [dealId, threadId, draftFollowup],
  );

  useEffect(() => {
    startGeneration(defaultTone, defaultLength);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startGeneration]);

  const handleToneChange = (newTone: Tone) => {
    setTone(newTone);
    startGeneration(newTone, length);
  };

  const handleLengthChange = (newLength: Length) => {
    setLength(newLength);
    startGeneration(tone, newLength);
  };

  // H-12: 60-second client-side timeout for AI generation.
  // If the server/stream hasn't responded within 60s, surface an error so the user can retry.
  useEffect(() => {
    if (status !== 'loading') return;
    const timer = setTimeout(() => {
      setStatus('error');
    }, 60_000);
    return () => clearTimeout(timer);
  }, [status]);

  // WebSocket delivery (streaming deltas + completion)
  useRealtime(
    workspaceId ? `workspace:${workspaceId}` : '',
    (msg: RealtimeMessage) => {
      const msgDraftId = msg.draftId as string | undefined;
      if (!msgDraftId || msgDraftId !== draftId) return;

      if (msg.type === 'followup.draft.delta') {
        wsDeliveredRef.current = true;
        const delta = (msg.delta as string | undefined) ?? '';
        setDraft((prev) => prev + delta);
        setStatus((prev) => (prev === 'loading' ? 'complete' : prev));
      } else if (msg.type === 'followup.draft.complete') {
        wsDeliveredRef.current = true;
        const text = (msg.draftText as string | undefined) ?? '';
        setDraft(text);
        setGeneratedDraft(text);
        setStreamComplete(true);
        setStatus('complete');
      } else if (msg.type === 'followup.draft.failed') {
        wsDeliveredRef.current = true;
        setStatus('error');
      }
    },
  );

  // Polling fallback: when WebSocket is unavailable (local dev, connection
  // drop, etc.), poll GET /followup/draft/:draftId every 2 seconds.
  useEffect(() => {
    if (!draftId || status !== 'loading') return;

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const poll = async () => {
      if (cancelled || wsDeliveredRef.current) return;
      try {
        const result = await fetchDraft(draftId).unwrap();
        if (cancelled || wsDeliveredRef.current) return;

        if (result.status === 'complete' && result.draftText) {
          setDraft(result.draftText);
          setGeneratedDraft(result.draftText);
          setStreamComplete(true);
          setStatus('complete');
        } else if (result.status === 'failed') {
          setStatus('error');
        }
      } catch {
        // Poll failure is transient — next poll will retry
      }
    };

    // Start polling after 3 seconds (give WebSocket a chance first)
    const startDelay = setTimeout(() => {
      if (cancelled || wsDeliveredRef.current) return;

      void poll();
      intervalId = setInterval(() => {
        if (wsDeliveredRef.current) {
          if (intervalId) clearInterval(intervalId);
          intervalId = null;
          return;
        }
        void poll();
      }, 2000);
    }, 3000);

    return () => {
      cancelled = true;
      clearTimeout(startDelay);
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };
  }, [draftId, status, fetchDraft]);

  const handleRefine = async (action: RefineAction, objection?: string) => {
    setRefining(true);
    try {
      const res = await refineFollowup({
        currentDraft: draft,
        action,
        objectionText: objection,
        dealId,
        threadId,
        tone,
        length,
      }).unwrap();
      setDraft(res.refinedText);
      setGeneratedDraft(res.refinedText);
    } catch {
      // Silent -- draft stays as-is
    } finally {
      setRefining(false);
      setShowObjectionInput(false);
      setObjectionText('');
    }
  };

  const handleClose = () => {
    if (draft && draft !== generatedDraft) {
      setConfirmAction('close');
      return;
    }
    onClose();
  };

  const handleCloseConfirm = () => {
    setConfirmAction(null);
    onClose();
  };

  const handleSend = async () => {
    if (!replyToEmail || !fromEmail) return;
    setSending(true);
    setSendError('');
    try {
      let body = draft
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/\n/g, '<br>');
      if (emailSignature) {
        body += '<br><br>--<br>' + emailSignature
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/\n/g, '<br>');
      }
      await sendEmail({
        to: replyToEmail,
        subject: replySubject ?? '',
        html: body,
        fromEmail,
        inReplyTo,
        dealId,
      }).unwrap();
      onSent?.();
      onClose();
    } catch {
      setSendError(t('error.title'));
    } finally {
      setSending(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(draft).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    });
  };

  const tones: { value: Tone; label: string }[] = [
    { value: 'formal', label: t('tone.formal') },
    { value: 'friendly', label: t('tone.friendly') },
    { value: 'casual', label: t('tone.casual') },
  ];
  const lengths: { value: Length; label: string }[] = [
    { value: 'short', label: t('length.short') },
    { value: 'medium', label: t('length.medium') },
    { value: 'long', label: t('length.long') },
  ];
  const refineActions: { key: RefineAction; label: string }[] = [
    { key: 'shorter', label: t('actions.shorter') },
    { key: 'longer', label: t('actions.longer') },
    { key: 'formal', label: t('actions.formal') },
    { key: 'casual', label: t('actions.casual') },
  ];

  return (
    <ResponsiveDialog open onClose={handleClose} ariaLabel="Draft follow-up email" maxWidth="max-w-2xl">
      <div className="flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <Typography variant="h3">{t('modal.title')}</Typography>
          <button
            onClick={handleClose}
            aria-label="Close"
            className="min-h-11 min-w-11 rounded-lg border-2 border-transparent p-1.5 text-slate-400 transition-all duration-200 hover:border-slate-200 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {/* Tone & Length toggles */}
          <div className="mb-4 flex flex-wrap gap-4">
            <div>
              <Typography variant="label" className="mb-1.5 block text-slate-500">
                {t('tone.label')}
              </Typography>
              <div className="flex gap-1">
                {tones.map((item) => (
                  <button
                    key={item.value}
                    onClick={() => handleToneChange(item.value)}
                    className={cn(
                      'rounded-full border-2 px-3 py-1 text-sm font-medium transition-all duration-200',
                      tone === item.value
                        ? 'border-violet-300 bg-violet-100 text-violet-700'
                        : 'border-transparent bg-slate-100 text-slate-600 hover:bg-slate-200',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Typography variant="label" className="mb-1.5 block text-slate-500">
                {t('length.label')}
              </Typography>
              <div className="flex gap-1">
                {lengths.map((item) => (
                  <button
                    key={item.value}
                    onClick={() => handleLengthChange(item.value)}
                    className={cn(
                      'rounded-full border-2 px-3 py-1 text-sm font-medium transition-all duration-200',
                      length === item.value
                        ? 'border-violet-300 bg-violet-100 text-violet-700'
                        : 'border-transparent bg-slate-100 text-slate-600 hover:bg-slate-200',
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Loading state */}
          {status === 'loading' && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
                <Typography variant="bodySm" className="text-slate-500">
                  {t('modal.generating')}
                </Typography>
              </div>
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className={cn(
                      'h-3 animate-pulse rounded bg-slate-100',
                      i === 4 && 'w-2/3',
                    )}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Complete state */}
          {status === 'complete' && (
            <>
              <textarea
                rows={8}
                className="w-full resize-none rounded-xl border-2 border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 transition-all duration-200 hover:border-violet-400 focus-visible:border-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/20 focus-visible:ring-offset-2"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              {/* Refine actions */}
              {streamComplete && (
              <div className="mt-3">
                <div className="flex flex-wrap gap-2">
                  {refineActions.map((action) => (
                    <Button
                      key={action.key}
                      variant="secondary"
                      size="sm"
                      loading={refining}
                      disabled={refining}
                      onClick={() => handleRefine(action.key)}
                      className="transition-all duration-200"
                    >
                      {action.label}
                    </Button>
                  ))}
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={refining}
                    onClick={() => startGeneration(tone, length)}
                    className="transition-all duration-200"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t('actions.regenerate')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={refining}
                    onClick={() => setShowObjectionInput((v) => !v)}
                    className="transition-all duration-200"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    {t('actions.addressObjection')}
                  </Button>
                </div>
                {showObjectionInput && (
                  <div className="mt-2 flex gap-2">
                    <Input
                      placeholder={t('actions.objectionPlaceholder')}
                      leftIcon={<MessageSquare className="h-4 w-4" />}
                      value={objectionText}
                      onChange={(e) => setObjectionText(e.target.value)}
                      autoFocus
                    />
                    <Button
                      size="sm"
                      disabled={!objectionText.trim() || refining}
                      onClick={() => handleRefine('address_objection', objectionText)}
                      className="transition-all duration-200"
                    >
                      {t('actions.objectionSubmit')}
                    </Button>
                  </div>
                )}
              </div>
              )}
            </>
          )}

          {/* Error state */}
          {status === 'error' && (
            <div className="rounded-xl border-2 border-red-200 bg-red-50 p-4 text-center">
              <Typography variant="bodySm" className="mb-3 text-red-600">
                {t('error.title')}
              </Typography>
              <Button variant="secondary" size="sm" onClick={() => startGeneration(tone, length)} className="transition-all duration-200">
                <RefreshCw className="h-3.5 w-3.5" />
                {t('error.retry')}
              </Button>
            </div>
          )}

          {/* Tier limit state */}
          {status === 'tierLimit' && (
            <div className="rounded-xl border-2 border-amber-200 bg-amber-50 p-4 text-center">
              <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-amber-500" />
              <Typography variant="bodySm" className="text-amber-800">
                {t('upgradeRequired')}
              </Typography>
            </div>
          )}

          {/* L-13: Inline close confirmation */}
          {confirmAction === 'close' && (
            <div className="mt-3 flex items-center gap-3 rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
              <Typography variant="bodySm" className="text-amber-700">
                {t('modal.confirmClose')}
              </Typography>
              <div className="ml-auto flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setConfirmAction(null)}>
                  {t('modal.confirmNo')}
                </Button>
                <Button variant="danger" size="sm" onClick={handleCloseConfirm}>
                  {t('modal.confirmYes')}
                </Button>
              </div>
            </div>
          )}

          {sendError && (
            <Typography variant="bodyXs" className="mt-2 text-red-500">
              {sendError}
            </Typography>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <Button variant="ghost" size="sm" onClick={handleClose} className="transition-all duration-200">
            {t('close')}
          </Button>
          {status === 'complete' && streamComplete && (
            <>
              <Button variant="secondary" size="sm" onClick={handleCopy} className="transition-all duration-200">
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? t('copied') : t('copy')}
              </Button>
              {replyToEmail && fromEmail && (
                <Button size="sm" loading={sending} onClick={handleSend} className="transition-all duration-200">
                  <Send className="h-3.5 w-3.5" />
                  {t('send')}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </ResponsiveDialog>
  );
}
