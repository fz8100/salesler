'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useCancelSubscriptionMutation } from '@/store/api/settingsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

interface CancelSectionProps {
  planName: string;
  periodEnd: string | null;
  show: boolean;
  onToggle: () => void;
  onCanceled: () => void;
}

const REASONS = ['too_expensive', 'missing_feature', 'not_using', 'switching', 'other'] as const;

export default function CancelSection({ planName, periodEnd, show, onToggle, onCanceled }: CancelSectionProps) {
  const t = useTranslations('settings.billing.cancel');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');

  const [cancelSubscription, { isLoading: canceling }] = useCancelSubscriptionMutation();

  const handleCancel = async () => {
    try {
      await cancelSubscription({
        reason: reason || 'other',
        feedback: feedback || undefined,
      }).unwrap();
      onCanceled();
    } catch {
      // silent
    }
  };

  return (
    <Card className="border-2 border-red-200 rounded-xl">
      <div className="p-6">
        <Typography variant="h5" className="text-neutral-600">{t('title')}</Typography>
        <Typography variant="bodyXs" className="mt-1 text-neutral-400">
          {t('description')}
        </Typography>
        {!show && (
          <button
            onClick={onToggle}
            className="mt-3 text-sm text-red-500 transition-all duration-200 hover:text-red-600 hover:underline active:scale-95"
          >
            {t('button')}
          </button>
        )}
        {show && (
          <div className="mt-4 rounded-xl border-2 border-neutral-200 p-4">
            <Typography variant="h5" className="mb-3">
              {t('modalTitle', { plan: planName })}
            </Typography>
            <Typography variant="bodySm" className="mb-2 text-neutral-600">
              {t('whyLeaving')}
            </Typography>
            <div className="mb-3 space-y-1.5">
              {REASONS.map((r) => (
                <Typography variant="label" as="label" key={r} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="cancelReason"
                    value={r}
                    checked={reason === r}
                    onChange={() => setReason(r)}
                    className="text-primary-500"
                  />
                  {t(`reasons.${r}`)}
                </Typography>
              ))}
            </div>
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder={t('feedbackPlaceholder')}
              className="mb-3 w-full rounded-lg border-2 border-neutral-200 p-2 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
              rows={2}
            />
            {periodEnd && (
              <Typography variant="bodyXs" className="mb-3 text-neutral-500">
                {t('keepAccess', { plan: planName, date: new Date(periodEnd).toLocaleDateString() })}
              </Typography>
            )}
            <div className="flex gap-2">
              <Button variant="danger" size="sm" className="active:scale-95" onClick={handleCancel} loading={canceling}>
                {canceling ? t('confirming') : t('confirm')}
              </Button>
              <Button variant="secondary" size="sm" className="active:scale-95" onClick={onToggle}>
                {t('keepSub')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
