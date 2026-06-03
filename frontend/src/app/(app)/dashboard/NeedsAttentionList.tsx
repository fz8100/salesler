'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Badge from '@/components/Badge';
import EmptyState from '@/components/EmptyState';
import { useSnoozeAttentionMutation, useDismissAttentionMutation } from '@/store/api/dashboardApi';
import { AlertTriangle } from 'lucide-react';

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
  onUpdate: () => void;
}

export default function NeedsAttentionList({ cards, onUpdate }: Props) {
  const t = useTranslations('dashboard.attention');
  const router = useRouter();
  const [snoozeOpen, setSnoozeOpen] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [snoozeAttention] = useSnoozeAttentionMutation();
  const [dismissAttention] = useDismissAttentionMutation();

  const handleSnooze = async (dealId: string, duration: '1d' | '3d' | '1w') => {
    setError('');
    try {
      await snoozeAttention({ dealId }).unwrap();
      setSnoozeOpen(null);
      onUpdate();
    } catch {
      // M-7: Show error message instead of silently swallowing
      setError(t('snoozeError'));
    }
  };

  const handleDismiss = async (dealId: string) => {
    setError('');
    try {
      await dismissAttention({ dealId }).unwrap();
      onUpdate();
    } catch {
      // M-7: Show error message instead of silently swallowing
      setError(t('dismissError'));
    }
  };

  return (
    <Card padding="none">
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {error && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
            <Typography variant="bodyXs" className="text-red-600">{error}</Typography>
          </div>
        )}
        {cards.length === 0 ? (
          <EmptyState
            icon={<AlertTriangle className="h-6 w-6" />}
            title={t('empty')}
          />
        ) : (
          <div className="space-y-3">
            {cards.map((card) => (
              <div
                key={card.dealId}
                className="flex items-start justify-between rounded-xl border border-slate-100 p-3 hover:bg-slate-50 transition-colors duration-200"
              >
                <div className="min-w-0 flex-1">
                  <button
                    className="text-left text-sm font-medium text-accent-600 hover:text-accent-700 transition-colors"
                    onClick={() => router.push(`/deals/${card.dealId}`)}
                  >
                    {card.dealName}
                  </button>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant="default" size="sm">{card.stageName}</Badge>
                    <span className="text-xs text-slate-500 tabular-nums">
                      ${(card.value / 100).toLocaleString()}
                    </span>
                  </div>
                  <Typography variant="caption" className="mt-1 text-slate-500">
                    {card.aiReason ?? card.factors[0] ?? ''}
                  </Typography>
                </div>

                <div className="ml-3 flex items-center gap-2">
                  <Badge variant="warning" size="sm">{card.score}</Badge>

                  <div className="relative">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSnoozeOpen(snoozeOpen === card.dealId ? null : card.dealId)}
                    >
                      {t('snooze')}
                    </Button>
                    {snoozeOpen === card.dealId && (
                      <div className="absolute right-0 top-full z-10 mt-1 rounded-xl border-2 border-slate-200 bg-white p-2 shadow-lg animate-scale-in">
                        {(['1d', '3d', '1w'] as const).map((d) => (
                          <button
                            key={d}
                            className="block w-full rounded-lg px-3 py-1.5 text-left text-sm hover:bg-slate-50 transition-colors"
                            onClick={() => handleSnooze(card.dealId, d)}
                          >
                            {t(`snooze${d}`)}
                          </button>
                        ))}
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
      </CardContent>
    </Card>
  );
}
