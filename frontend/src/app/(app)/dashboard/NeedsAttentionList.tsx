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
import { useLazyGetDealEmailContextQuery } from '@/store/api/dealsApi';
import { AlertTriangle, Sparkles } from 'lucide-react';
import DraftFollowupModal from '@/app/(app)/deals/[id]/DraftFollowupModal';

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
  const [fetchEmailContext] = useLazyGetDealEmailContextQuery();

  const [draftDeal, setDraftDeal] = useState<{ dealId: string; dealName: string } | null>(null);
  const [emailContext, setEmailContext] = useState<{
    threadId?: string;
    replyToEmail?: string;
    replySubject?: string;
    fromEmail?: string;
    inReplyTo?: string;
  }>({});

  const handleDraftReply = async (dealId: string, dealName: string) => {
    try {
      const ctx = await fetchEmailContext(dealId).unwrap();
      if (ctx.hasEmailContext) {
        setEmailContext({
          threadId: ctx.threadId,
          replyToEmail: ctx.replyToEmail,
          replySubject: ctx.replySubject,
          fromEmail: ctx.fromEmail,
          inReplyTo: ctx.inReplyTo,
        });
      }
    } catch {
      // Proceed without email context
    }
    setDraftDeal({ dealId, dealName });
  };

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
    <Card padding="none" className="p-5">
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
            icon={<AlertTriangle className="h-5 w-5" />}
            title={t('empty')}
            compact
          />
        ) : (
          <div className="space-y-4">
            {cards.map((card) => (
              <div
                key={card.dealId}
                className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 rounded-xl border border-slate-100 p-3 sm:p-4 hover:bg-slate-50 transition-all hover:shadow-sm duration-200"
              >
                <div className="min-w-0 flex-1">
                  <button
                    className="block text-left text-sm font-medium text-accent-600 hover:text-accent-700 transition-colors truncate w-full"
                    onClick={() => router.push(`/deals/${card.dealId}`)}
                  >
                    {card.dealName}
                  </button>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant="default" size="sm">{card.stageName}</Badge>
                    <Typography variant="bodyXs" className="text-slate-500 tabular-nums">
                      ${(card.value / 100).toLocaleString()}
                    </Typography>
                  </div>
                  {(card.aiReason ?? card.factors[0]) && (
                    <Typography variant="bodyXs" className="mt-2 inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                      {card.aiReason ?? card.factors[0]}
                    </Typography>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2 sm:ml-3">
                  <Badge variant="warning" size="sm" className="hidden sm:inline-flex">{card.score}</Badge>

                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDraftReply(card.dealId, card.dealName)}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <Typography variant="bodySm" className="hidden sm:inline">{t('draftReply')}</Typography>
                  </Button>

                  <div className="relative">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSnoozeOpen(snoozeOpen === card.dealId ? null : card.dealId)}
                    >
                      {t('snooze')}
                    </Button>
                    {snoozeOpen === card.dealId && (
                      <div className="absolute right-0 top-full z-10 mt-1 min-w-[180px] rounded-xl border-2 border-slate-200 bg-white p-2 shadow-lg animate-scale-in">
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

      {draftDeal && (
        <DraftFollowupModal
          dealId={draftDeal.dealId}
          dealName={draftDeal.dealName}
          threadId={emailContext.threadId}
          replyToEmail={emailContext.replyToEmail}
          replySubject={emailContext.replySubject}
          fromEmail={emailContext.fromEmail}
          inReplyTo={emailContext.inReplyTo}
          onClose={() => {
            setDraftDeal(null);
            setEmailContext({});
          }}
          onSent={() => onUpdate()}
        />
      )}
    </Card>
  );
}
