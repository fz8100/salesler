'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useDeclineProposalMutation } from '@/store/api/publicProposalApi';
import Typography from '@/components/Typography';

interface DeclineModalProps {
  token: string;
  onClose: () => void;
  onDeclined: () => void;
}

export default function DeclineModal({ token, onClose, onDeclined }: DeclineModalProps) {
  const t = useTranslations('proposals.public');
  const [reason, setReason] = useState('');
  const [declineProposal, { isLoading: submitting }] = useDeclineProposalMutation();
  const [error, setError] = useState('');

  const handleDecline = async () => {
    setError('');
    try {
      await declineProposal({
        token,
        reason: reason.trim() || undefined,
      }).unwrap();
      onDeclined();
    } catch {
      setError(t('declineModal.error'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="animate-scale-in w-full max-w-md rounded-2xl bg-white p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <Typography variant="h3" className="mb-1 text-neutral-900">{t('declineModal.title')}</Typography>
        <Typography variant="bodySm" className="mb-5 text-neutral-500">{t('declineModal.subtitle')}</Typography>

        <div className="mb-5">
          <Typography variant="label" as="label" className="mb-1.5 block">
            {t('declineModal.reason')}
          </Typography>
          <textarea
            rows={3}
            className="w-full rounded-lg border-2 border-neutral-300 px-3 py-2 text-sm placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
            placeholder="Budget constraints, different direction..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        {error && <Typography variant="bodySm" className="mb-4 text-red-600">{error}</Typography>}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border-2 border-neutral-300 px-4 py-2 text-sm font-medium text-neutral-700 transition-all duration-200 hover:bg-neutral-50 active:scale-95"
          >
            {t('declineModal.cancel')}
          </button>
          <button
            type="button"
            onClick={handleDecline}
            disabled={submitting}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-all duration-200 hover:bg-red-700 active:scale-95 disabled:opacity-50"
          >
            {submitting ? t('declineModal.declining') : t('declineModal.declineButton')}
          </button>
        </div>
      </div>
    </div>
  );
}
