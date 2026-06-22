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
import { AlertTriangle, Sparkles, MoreHorizontal } from 'lucide-react';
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
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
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
      setMenuOpen(null);
      onUpdate();
    } catch {
      setError(t('snoozeError'));
    }
  };

  const handleDismiss = async (dealId: string) => {
    setError('');
    try {
      await dismissAttention({ dealId }).unwrap();
      setMenuOpen(null);
      onUpdate();
    } catch {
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
          <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2">
            <Typography variant="bodyXs" className="text-danger">{error}</Typography>
          </div>
        )}
        {cards.length === 0 ? (
          <EmptyState
            icon={<AlertTriangle className="h-5 w-5" />}
            title={t('empty')}
            compact
          />
        ) : (
          <div className="space-y-2">
            {cards.map((card) => (
              <div
                key={card.dealId}
                className="group relative rounded-xl border border-neutral-100 bg-white p-3 transition-all duration-200 hover:shadow-card"
              >
                <div className="flex items-start gap-3">
                  {/* Score circle */}
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-warning/10 text-xs font-bold text-warning">
                    {card.score}
                  </div>

                  {/* Main content */}
                  <div className="min-w-0 flex-1">
                    <button
                      onClick={() => router.push(`/deals/${card.dealId}`)}
                      className="text-left text-sm font-semibold text-neutral-900 hover:text-primary-600 transition-colors truncate w-full"
                    >
                      {card.dealName}
                    </button>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                      <Badge variant="default" size="sm">{card.stageName}</Badge>
                      <Typography variant="bodyXs" className="text-neutral-500 tabular-nums">
                        ${(card.value / 100).toLocaleString()}
                      </Typography>
                    </div>
                    {(card.aiReason ?? card.factors[0]) && (
                      <Typography variant="bodyXs" className="mt-1 text-neutral-500 line-clamp-1">
                        {card.aiReason ?? card.factors[0]}
                      </Typography>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDraftReply(card.dealId, card.dealName)}
                      title={t('draftReply')}
                      className="h-8 w-8 p-0"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </Button>

                    <div className="relative">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setMenuOpen(menuOpen === card.dealId ? null : card.dealId)}
                        className="h-8 w-8 p-0"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                      {menuOpen === card.dealId && (
                        <div className="absolute right-0 top-full z-10 mt-1 w-40 rounded-xl border border-neutral-100 bg-white p-1 shadow-modal animate-scale-in">
                          <button
                            className="block w-full rounded-lg px-3 py-2 text-left text-sm text-neutral-600 hover:bg-neutral-50 transition-colors"
                            onClick={() => handleSnooze(card.dealId, '1d')}
                          >
                            {t('snooze1d')}
                          </button>
                          <button
                            className="block w-full rounded-lg px-3 py-2 text-left text-sm text-neutral-600 hover:bg-neutral-50 transition-colors"
                            onClick={() => handleSnooze(card.dealId, '3d')}
                          >
                            {t('snooze3d')}
                          </button>
                          <button
                            className="block w-full rounded-lg px-3 py-2 text-left text-sm text-neutral-600 hover:bg-neutral-50 transition-colors"
                            onClick={() => handleSnooze(card.dealId, '1w')}
                          >
                            {t('snooze1w')}
                          </button>
                          <div className="my-0.5 border-t border-neutral-100" />
                          <button
                            className="block w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-red-50 transition-colors"
                            onClick={() => handleDismiss(card.dealId)}
                          >
                            {t('dismiss')}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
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
