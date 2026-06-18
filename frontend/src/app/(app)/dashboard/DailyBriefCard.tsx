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

/** Strip "Hey X," / "Good morning," etc. from narrative start */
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

  // Collapse state — collapsed by default, persisted in sessionStorage
  const [collapsed, setCollapsed] = useState(true);
  useEffect(() => {
    const stored = sessionStorage.getItem(SESSION_KEY);
    // Default to collapsed unless explicitly expanded
    setCollapsed(stored !== 'false');
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      sessionStorage.setItem(SESSION_KEY, String(next));
      return next;
    });
  };

  // When a new brief is generated, auto-expand by clearing session flag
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
        <Card padding="none" className="p-5">
          <CardHeader>
            <CardTitle>{t('upgradeTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <Typography variant="bodySm" className="text-slate-500">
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
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/60 bg-gradient-to-br from-emerald-50/50 via-white to-teal-50/30 shadow-sm transition-all hover:shadow-md">
          {/* Decorative background circles */}
          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-emerald-100/40" />
          <div className="pointer-events-none absolute -bottom-6 -left-6 h-24 w-24 rounded-full bg-teal-100/30" />

          <div className="relative flex items-center gap-5 p-5">
            {/* Icon */}
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-sm">
              <Sparkles className="h-5 w-5 text-white" />
            </div>

            {/* Text */}
            <div className="min-w-0 flex-1">
              <Typography variant="bodySm" className="font-semibold text-slate-800">
                {t('title')}
              </Typography>
              <Typography variant="bodyXs" className="mt-0.5 text-slate-500">
                {t('emptyDescription')}
              </Typography>
            </div>

            {/* Actions */}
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
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/60 hover:text-slate-600 transition-colors duration-200"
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
      <Card padding="none" className="p-5 rounded-2xl border-slate-200/70 shadow-sm">
        <CardHeader className="flex-row items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="icon-bg-emerald flex h-8 w-8 items-center justify-center rounded-lg">
              <Sparkles className="h-4 w-4" />
            </span>
            <CardTitle>{t('title')}</CardTitle>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={toggleCollapsed}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors duration-200"
              aria-label={collapsed ? 'Expand brief' : 'Collapse brief'}
            >
              <ChevronDown className={cn(
                'h-4.5 w-4.5 transition-transform duration-200',
                collapsed && '-rotate-90',
              )} />
            </button>
            <button
              onClick={() => setShowSettings(true)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors duration-200"
              aria-label={t('settings')}
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </CardHeader>

        {/* Collapsed: show truncated first paragraph */}
        {collapsed && (
          <CardContent className="pt-0">
            <Typography variant="bodySm" className="text-slate-600 line-clamp-2">
              {stripGreeting(brief.narrative)}
            </Typography>
            <button
              type="button"
              onClick={toggleCollapsed}
              className="mt-1 text-xs font-medium text-accent-600 hover:text-accent-700 transition-colors"
            >
              {t('readMore')}
            </button>
          </CardContent>
        )}

        {/* Expanded: full content */}
        <div className={cn(
          'grid transition-[grid-template-rows] duration-300 ease-in-out',
          collapsed ? 'grid-rows-[0fr]' : 'grid-rows-[1fr]',
        )}>
          <div className="overflow-hidden">
            <CardContent className="space-y-4">
              <Typography variant="bodySm" className="whitespace-pre-wrap text-slate-700">
                {stripGreeting(brief.narrative)}
              </Typography>

              {brief.priorityDeals.length > 0 && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <Typography variant="label" className="text-slate-500">
                    {t('priorityDeals')}
                  </Typography>
                  {brief.priorityDeals.map((deal) => (
                    <div
                      key={deal.dealId}
                      className="flex items-center justify-between rounded-lg p-2 hover:bg-slate-50 transition-colors duration-200"
                    >
                      <div className="min-w-0 flex-1">
                        <button
                          className="block text-left text-sm font-medium text-accent-600 hover:text-accent-700 transition-colors truncate w-full"
                          onClick={() => router.push(`/deals/${deal.dealId}`)}
                        >
                          {deal.name}
                        </button>
                        <Typography variant="caption" className="block text-slate-400 truncate w-full">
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

              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <Typography variant="caption" className="text-slate-400">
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
