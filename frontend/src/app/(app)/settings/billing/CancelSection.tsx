'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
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
  const [canceling, setCanceling] = useState(false);

  const handleCancel = async () => {
    setCanceling(true);
    try {
      await apiClient.post('/billing/cancel', {
        reason: reason || 'other',
        feedback: feedback || undefined,
      });
      onCanceled();
    } catch {
      // silent
    } finally {
      setCanceling(false);
    }
  };

  return (
    <Card className="border-red-100">
      <div className="p-6">
        <Typography variant="h5" className="text-slate-600">{t('title')}</Typography>
        <Typography variant="bodyXs" className="mt-1 text-slate-400">
          {t('description')}
        </Typography>
        {!show && (
          <button
            onClick={onToggle}
            className="mt-3 text-sm text-red-500 hover:text-red-600 hover:underline"
          >
            {t('button')}
          </button>
        )}
        {show && (
          <div className="mt-4 rounded-lg border border-slate-200 p-4">
            <Typography variant="h5" className="mb-3">
              {t('modalTitle', { plan: planName })}
            </Typography>
            <Typography variant="bodySm" className="mb-2 text-slate-600">
              {t('whyLeaving')}
            </Typography>
            <div className="mb-3 space-y-1.5">
              {REASONS.map((r) => (
                <label key={r} className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="cancelReason"
                    value={r}
                    checked={reason === r}
                    onChange={() => setReason(r)}
                    className="text-accent-500"
                  />
                  {t(`reasons.${r}`)}
                </label>
              ))}
            </div>
            <textarea
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder={t('feedbackPlaceholder')}
              className="mb-3 w-full rounded border border-slate-200 p-2 text-sm"
              rows={2}
            />
            {periodEnd && (
              <Typography variant="bodyXs" className="mb-3 text-slate-500">
                {t('keepAccess', { plan: planName, date: new Date(periodEnd).toLocaleDateString() })}
              </Typography>
            )}
            <div className="flex gap-2">
              <Button variant="danger" size="sm" onClick={handleCancel} loading={canceling}>
                {canceling ? t('confirming') : t('confirm')}
              </Button>
              <Button variant="secondary" size="sm" onClick={onToggle}>
                {t('keepSub')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
