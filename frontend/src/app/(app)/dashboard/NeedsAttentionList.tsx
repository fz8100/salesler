'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Card from '@/components/Card';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { apiClient } from '@/lib/apiClient';

interface AttentionCard {
  dealId: string;
  dealName: string;
  value: number;
  stage: string;
  stageName: string;
  score: number;
  factors: string[];
  aiReason?: string;
}

interface Props {
  cards: AttentionCard[];
  tier: string;
  onUpdate: () => void;
}

export default function NeedsAttentionList({ cards, tier, onUpdate }: Props) {
  const t = useTranslations('dashboard.attention');
  const router = useRouter();
  const [snoozeOpen, setSnoozeOpen] = useState<string | null>(null);

  const handleSnooze = async (dealId: string, duration: '1d' | '3d' | '1w') => {
    try {
      await apiClient.post(`/dashboard/attention/${dealId}/snooze`, { duration });
      setSnoozeOpen(null);
      onUpdate();
    } catch {
      // handled
    }
  };

  const handleDismiss = async (dealId: string) => {
    try {
      await apiClient.post(`/dashboard/attention/${dealId}/dismiss`);
      onUpdate();
    } catch {
      // handled
    }
  };

  return (
    <Card variant="ambient" className="p-6">
      <Typography variant="h3">{t('title')}</Typography>

      {cards.length === 0 ? (
        <Typography variant="bodySm" className="mt-4 text-slate-400">
          {t('empty')}
        </Typography>
      ) : (
        <div className="mt-4 space-y-3">
          {cards.map((card) => (
            <div
              key={card.dealId}
              className="flex items-start justify-between rounded-lg border border-slate-100 p-3"
            >
              <div className="min-w-0 flex-1">
                <button
                  className="text-left text-sm font-medium text-blue-600 hover:underline"
                  onClick={() => router.push(`/deals/${card.dealId}`)}
                >
                  {card.dealName}
                </button>
                <div className="mt-1 flex items-center gap-2">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                    {card.stageName}
                  </span>
                  <span className="text-xs text-slate-500">
                    ${(card.value / 100).toLocaleString()}
                  </span>
                </div>
                <Typography variant="caption" className="mt-1 text-slate-500">
                  {card.aiReason ?? card.factors[0] ?? ''}
                </Typography>
              </div>

              <div className="ml-3 flex items-center gap-2">
                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700">
                  {card.score}
                </span>

                <div className="relative">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSnoozeOpen(snoozeOpen === card.dealId ? null : card.dealId)}
                  >
                    {t('snooze')}
                  </Button>
                  {snoozeOpen === card.dealId && (
                    <div className="absolute right-0 top-full z-10 mt-1 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
                      <button
                        className="block w-full rounded px-3 py-1 text-left text-sm hover:bg-slate-50"
                        onClick={() => handleSnooze(card.dealId, '1d')}
                      >
                        {t('snooze1d')}
                      </button>
                      <button
                        className="block w-full rounded px-3 py-1 text-left text-sm hover:bg-slate-50"
                        onClick={() => handleSnooze(card.dealId, '3d')}
                      >
                        {t('snooze3d')}
                      </button>
                      <button
                        className="block w-full rounded px-3 py-1 text-left text-sm hover:bg-slate-50"
                        onClick={() => handleSnooze(card.dealId, '1w')}
                      >
                        {t('snooze1w')}
                      </button>
                    </div>
                  )}
                </div>

                <Button variant="ghost" size="sm" onClick={() => handleDismiss(card.dealId)}>
                  {t('dismiss')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
