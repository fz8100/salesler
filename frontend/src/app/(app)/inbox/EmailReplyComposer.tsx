'use client';

import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import Button from '@/components/Button';

interface EmailReplyComposerProps {
  replySubject: string;
  onReplySubjectChange: (value: string) => void;
  replyBody: string;
  onReplyBodyChange: (value: string) => void;
  sendError: string;
  sending: boolean;
  onSend: () => void;
  onCancel: () => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  replyingTo: string;
}

export default function EmailReplyComposer({
  replySubject,
  onReplySubjectChange,
  replyBody,
  onReplyBodyChange,
  sendError,
  sending,
  onSend,
  onCancel,
  onKeyDown,
  replyingTo,
}: EmailReplyComposerProps) {
  const t = useTranslations('inbox.thread');

  return (
    <div className="border-t-2 border-neutral-200 p-4">
      <div className="rounded-xl border-2 border-neutral-200 bg-white">
        <div className="border-b-2 border-neutral-100 px-3 py-2">
          <Typography variant="caption" className="mb-1">
            {t('replyingTo')} {replyingTo}
          </Typography>
          <input
            type="text"
            className="w-full border-0 bg-transparent text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none"
            value={replySubject}
            onChange={(e) => onReplySubjectChange(e.target.value)}
            placeholder={t('subjectPlaceholder')}
          />
        </div>
        <textarea
          className="w-full resize-none border-0 px-3 py-2 text-sm text-neutral-900 placeholder-neutral-400 transition-all duration-200 focus:outline-none"
          rows={4}
          placeholder={t('composerPlaceholder')}
          value={replyBody}
          onChange={(e) => onReplyBodyChange(e.target.value)}
          onKeyDown={onKeyDown}
          autoFocus
        />
        {sendError && (
          <Typography variant="bodyXs" className="rounded-lg px-3 text-red-500">
            {sendError}
          </Typography>
        )}
        <div className="flex items-center justify-between border-t border-neutral-100 px-3 py-2">
          <Typography variant="caption">{t('sendHint')}</Typography>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onCancel}
            >
              {t('cancel')}
            </Button>
            <Button
              size="sm"
              loading={sending}
              disabled={!replyBody.trim()}
              onClick={onSend}
            >
              {t('send')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
