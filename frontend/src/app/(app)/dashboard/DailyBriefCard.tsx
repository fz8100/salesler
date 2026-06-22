'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import UpgradeModal from '@/components/UpgradeModal';
import { useRegenerateBriefMutation } from '@/store/api/dashboardApi';
import { useLazyGetDealEmailContextQuery } from '@/store/api/dealsApi';
import { Sparkles, RefreshCw, Settings, Send, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import BriefSettingsModal from './BriefSettingsModal';
import DraftFollowupModal from '@/app/(app)/deals/[id]/DraftFollowupModal';

const SESSION_KEY = 'brief-collapsed';

function stripGreeting(text: string): string {
  return text.replace(/^(Hey\s+\w+[,!.]?\s*|Good\s+(morning|afternoon|evening)[,!.]?\s*)/i, '').trim();
}

interface BriefData {
  narrative: string;
  priorityDeals: { dealId: string; name: string; reason: string }[];
  wins: { dealId: string; name: string; value: number }[];
  totalOpenDeals: number;
  totalOpenValue: number;
  regenerateCount: number;
  generatedAt: string;
}

interface Props {
  brief: BriefData | null;
  tier: string;
  onRegenerate: () => void;
}

export default function DailyBriefCard({ brief, tier, onRegenerate }: Props) {
  const t = useTranslations('dashboard.brief');
  const router = useRouter();
  const [showSettings, setShowSettings] = useState(false);
  const [regenerateBrief, { isLoading: regenerating }] = useRegenerateBriefMutation();
  const [fetchEmailContext] = useLazyGetDealEmailContextQuery();

  const [draftDeal, setDraftDeal] = useState<{ dealId: string; dealName: string } | null>(null);
  const [emailContext, setEmailContext] = useState<{
    threadId?: string;
    replyToEmail?: string;
    replySubject?: string;
    fromEmail?: string;
    inReplyTo?: string;
  }>({});

  const [collapsed, setCollapsed] = useState(true);
  useEffect(() => {
    const stored = sessionStorage.getItem(SESSION_KEY);
    setCollapsed(stored !== 'false');
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      sessionStorage.setItem(SESSION_KEY, String(next));
      return next;
    });
  };

  const prevGeneratedAt = useRef(brief?.generatedAt);
  useEffect(() => {
    if (brief?.generatedAt && brief.generatedAt !== prevGeneratedAt.current) {
      prevGeneratedAt.current = brief.generatedAt;
      setCollapsed(false);
      sessionStorage.removeItem(SESSION_KEY);
    }
  }, [brief?.generatedAt]);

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

  const canAccessBrief = tier === 'solo' || tier === 'team';
  const [showUpgrade, setShowUpgrade] = useState(false);

  if (!canAccessBrief) {
    return (
      <>
        <Card padding="none">
          <CardHeader>
            <CardTitle>{t('upgradeTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <Typography variant="bodySm" className="text-neutral-500">
              {t('upgradeDescription')}
            </Typography>
            <div className="mt-4 flex gap-2">
              <Button variant="primary" size="sm" onClick={() => setShowUpgrade(true)}>
                {t('upgradeCta')}
              </Button>
            </div>
          </CardContent>
        </Card>
        <UpgradeModal
          open={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          feature="ai_daily_brief"
          currentTier={tier as 'free'}
        />
      </>
    );
  }

  const handleRegenerate = async () => {
    try {
      await regenerateBrief().unwrap();
      onRegenerate();
    } catch {
      // handled
    }
  };

  if (!brief) {
    return (
      <>
        <div className="relative overflow-hidden rounded-[24px] border border-neutral-200/60 bg-gradient-to-br from-primary-50/50 via-white to-purple-50/30 shadow-card transition-all hover:shadow-card-hover">
          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-primary-100/40" />
          <div className="pointer-events-none absolute -bottom-6 -left-6 h-24 w-24 rounded-full bg-purple-100/30" />

          <div className="relative flex items-center gap-5 p-6">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-500 to-purple-600 shadow-sm">
              <Sparkles className="h-5 w-5 text-white" />
            </div>

            <div className="min-w-0 flex-1">
              <Typography variant="bodySm" className="font-semibold text-neutral-800">
                {t('title')}
              </Typography>
              <Typography variant="bodyXs" className="mt-0.5 text-neutral-500">
                {t('emptyDescription')}
              </Typography>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={handleRegenerate}
                loading={regenerating}
                iconLeft={<Sparkles className="h-3.5 w-3.5" />}
              >
                {t('generateNow')}
              </Button>
              <button
                onClick={() => setShowSettings(true)}
                className="rounded-full p-1.5 text-neutral-400 hover:bg-white/60 hover:text-neutral-600 transition-colors duration-200"
                aria-label={t('settings')}
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {showSettings && <BriefSettingsModal onClose={() => setShowSettings(false)} />}
      </>
    );
  }

  return (
    <>
      <Card padding="none" className="rounded-[24px]">
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="icon-bg-purple flex h-8 w-8 items-center justify-center rounded-xl">
              <Sparkles className="h-4 w-4" />
            </span>
            <CardTitle>{t('title')}</CardTitle>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={toggleCollapsed}
              className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 transition-colors duration-200"
              aria-label={collapsed ? 'Expand brief' : 'Collapse brief'}
            >
              <ChevronDown className={cn(
                'h-4.5 w-4.5 transition-transform duration-200',
                collapsed && '-rotate-90',
              )} />
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 transition-colors duration-200"
              aria-label={t('settings')}
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </CardHeader>

        {collapsed && (
          <CardContent className="pt-0">
            <Typography variant="bodySm" className="text-neutral-600 line-clamp-2">
              {stripGreeting(brief.narrative)}
            </Typography>
            <button
              type="button"
              onClick={toggleCollapsed}
              className="mt-1 text-xs font-medium text-primary-600 hover:text-primary-700 transition-colors"
            >
              {t('readMore')}
            </button>
          </CardContent>
        )}

        <div className={cn(
          'grid transition-[grid-template-rows] duration-300 ease-in-out',
          collapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]',
        )}>
          <div className="overflow-hidden">
            <CardContent>
              <Typography variant="bodySm" className="whitespace-pre-wrap text-neutral-700">
                {stripGreeting(brief.narrative)}
              </Typography>

              {brief.priorityDeals.length > 0 && (
                <div className="mt-4 space-y-2 border-t border-neutral-100 pt-3">
                  <Typography variant="label" className="text-neutral-500">
                    {t('priorityDeals')}
                  </Typography>
                  {brief.priorityDeals.map((deal) => (
                    <div
                      key={deal.dealId}
                      className="flex items-center justify-between rounded-xl p-2 hover:bg-neutral-50 transition-colors duration-200"
                    >
                      <div className="min-w-0 flex-1">
                        <button
                          className="block text-left text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors truncate w-full"
                          onClick={() => router.push(`/deals/${deal.dealId}`)}
                        >
                          {deal.name}
                        </button>
                        <Typography variant="caption" className="block text-neutral-400 truncate w-full">
                          {deal.reason}
                        </Typography>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDraftReply(deal.dealId, deal.name)}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {t('draftReply')}
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3">
                <Typography variant="caption" className="text-neutral-400">
                  {brief.regenerateCount >= 3
                    ? t('limitReached')
                    : t('regenerateRemaining', { remaining: 3 - brief.regenerateCount })}
                </Typography>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRegenerate}
                  loading={regenerating}
                  disabled={brief.regenerateCount >= 3}
                  iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
                >
                  {brief.regenerateCount >= 3 ? t('limitReached') : t('regenerate')}
                </Button>
              </div>
            </CardContent>
          </div>
        </div>
      </Card>

      {showSettings && <BriefSettingsModal onClose={() => setShowSettings(false)} />}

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
          onSent={() => onRegenerate()}
        />
      )}
    </>
  );
}
