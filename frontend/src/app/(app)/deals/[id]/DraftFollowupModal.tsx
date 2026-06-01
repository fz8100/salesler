'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import { useRealtime, type RealtimeMessage } from '@/hooks/useRealtime';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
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

interface DraftResponse {
  draftId: string;
  status: string;
}

interface RefineResponse {
  refinedText: string;
}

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
  const user = getUser();
  const workspaceId = user?.workspaceId ?? '';

  const [status, setStatus] = useState<GenerationStatus>('idle');
  const [draft, setDraft] = useState('');
  const [generatedDraft, setGeneratedDraft] = useState('');
  const [draftId, setDraftId] = useState<string | null>(null);
  const [tone, setTone] = useState<Tone>('friendly');
  const [length, setLength] = useState<Length>('medium');
  const [refining, setRefining] = useState(false);
  const [streamComplete, setStreamComplete] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [copied, setCopied] = useState(false);
  const [showObjectionInput, setShowObjectionInput] = useState(false);
  const [objectionText, setObjectionText] = useState('');
  const [emailSignature, setEmailSignature] = useState('');

  useEffect(() => {
    if (!workspaceId) return;
    apiClient
      .get<{ emailSignature?: string }>(`/workspaces/${workspaceId}`)
      .then((ws) => setEmailSignature(ws.emailSignature ?? ''))
      .catch(() => {});
  }, [workspaceId]);

  const startGeneration = useCallback(
    async (newTone: Tone, newLength: Length) => {
      setStatus('loading');
      setDraft('');
      setStreamComplete(false);
      setSendError('');
      try {
        const res = await apiClient.post<DraftResponse>('/followup/draft', {
          dealId,
          threadId,
          tone: newTone,
          length: newLength,
        });
        setDraftId(res.draftId);
      } catch (err) {
        if ((err as { status?: number }).status === 402) {
          setStatus('tierLimit');
        } else {
          setStatus('error');
        }
      }
    },
    [dealId, threadId],
  );

  useEffect(() => {
    startGeneration('friendly', 'medium');
  }, [startGeneration]);

  const handleToneChange = (newTone: Tone) => {
    setTone(newTone);
    startGeneration(newTone, length);
  };

  const handleLengthChange = (newLength: Length) => {
    setLength(newLength);
    startGeneration(tone, newLength);
  };

  useRealtime(
    workspaceId ? `workspace:${workspaceId}` : '',
    (msg: RealtimeMessage) => {
      const msgDraftId = msg.draftId as string | undefined;
      if (!msgDraftId || msgDraftId !== draftId) return;

      if (msg.type === 'followup.draft.delta') {
        const delta = (msg.delta as string | undefined) ?? '';
        setDraft((prev) => prev + delta);
        setStatus((prev) => (prev === 'loading' ? 'complete' : prev));
      } else if (msg.type === 'followup.draft.complete') {
        const text = (msg.draftText as string | undefined) ?? '';
        setDraft(text);
        setGeneratedDraft(text);
        setStreamComplete(true);
        setStatus('complete');
      } else if (msg.type === 'followup.draft.failed') {
        setStatus('error');
      }
    },
  );

  const handleRefine = async (action: RefineAction, objection?: string) => {
    setRefining(true);
    try {
      const res = await apiClient.post<RefineResponse>('/followup/refine', {
        currentDraft: draft,
        action,
        objectionText: objection,
        dealId,
        threadId,
        tone,
        length,
      });
      setDraft(res.refinedText);
      setGeneratedDraft(res.refinedText);
    } catch {
      // Silent — draft stays as-is
    } finally {
      setRefining(false);
      setShowObjectionInput(false);
      setObjectionText('');
    }
  };

  const handleClose = () => {
    if (draft && draft !== generatedDraft) {
      if (!window.confirm(t('modal.confirmClose'))) return;
    }
    onClose();
  };

  const handleSend = async () => {
    if (!replyToEmail || !fromEmail) return;
    setSending(true);
    setSendError('');
    try {
      let body = draft.replace(/\n/g, '<br>');
      if (emailSignature) {
        body += '<br><br>--<br>' + emailSignature.replace(/\n/g, '<br>');
      }
      await apiClient.post('/email/send', {
        to: replyToEmail,
        subject: replySubject ?? '',
        html: body,
        fromEmail,
        inReplyTo,
      });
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
            className="min-h-11 min-w-11 rounded p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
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
                      'rounded-full px-3 py-1 text-sm font-medium transition-colors',
                      tone === item.value
                        ? 'bg-violet-100 text-violet-700'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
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
                      'rounded-full px-3 py-1 text-sm font-medium transition-colors',
                      length === item.value
                        ? 'bg-violet-100 text-violet-700'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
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
              <Typography variant="bodySm" className="text-slate-500">
                {t('modal.generating')}
              </Typography>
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
                className="w-full resize-none rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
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
                    >
                      {action.label}
                    </Button>
                  ))}
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={refining}
                    onClick={() => startGeneration(tone, length)}
                  >
                    {t('actions.regenerate')}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={refining}
                    onClick={() => setShowObjectionInput((v) => !v)}
                  >
                    {t('actions.addressObjection')}
                  </Button>
                </div>
                {showObjectionInput && (
                  <div className="mt-2 flex gap-2">
                    <input
                      type="text"
                      className="flex-1 rounded border border-slate-300 px-3 py-1.5 text-sm placeholder-slate-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-500/20"
                      placeholder={t('actions.objectionPlaceholder')}
                      value={objectionText}
                      onChange={(e) => setObjectionText(e.target.value)}
                      autoFocus
                    />
                    <Button
                      size="sm"
                      disabled={!objectionText.trim() || refining}
                      onClick={() => handleRefine('address_objection', objectionText)}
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
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-center">
              <Typography variant="bodySm" className="mb-3 text-red-600">
                {t('error.title')}
              </Typography>
              <Button variant="secondary" size="sm" onClick={() => startGeneration(tone, length)}>
                {t('error.retry')}
              </Button>
            </div>
          )}

          {/* Tier limit state */}
          {status === 'tierLimit' && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-center">
              <svg
                className="mx-auto mb-2 h-6 w-6 text-amber-500"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
              </svg>
              <Typography variant="bodySm" className="text-amber-800">
                {t('upgradeRequired')}
              </Typography>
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
          <Button variant="ghost" size="sm" onClick={handleClose}>
            {t('close')}
          </Button>
          {status === 'complete' && streamComplete && (
            <>
              <Button variant="secondary" size="sm" onClick={handleCopy}>
                {copied ? t('copied') : t('copy')}
              </Button>
              {replyToEmail && fromEmail && (
                <Button size="sm" loading={sending} onClick={handleSend}>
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
