'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Card, { CardHeader, CardTitle, CardContent } from '@/components/Card';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { useRegenerateBriefMutation } from '@/store/api/dashboardApi';
import { Sparkles, RefreshCw, Settings } from 'lucide-react';
import BriefSettingsModal from './BriefSettingsModal';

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

  const canAccessBrief = tier === 'pro' || tier === 'team';

  if (!canAccessBrief) {
    return (
      <Card padding="none">
        <CardHeader>
          <CardTitle>{t('upgradeTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <Typography variant="bodySm" className="text-slate-500">
            {t('upgradeDescription')}
          </Typography>
          <Button variant="primary" size="sm" className="mt-4" onClick={() => router.push('/settings')}>
            {t('upgradeCta')}
          </Button>
        </CardContent>
      </Card>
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

  return (
    <>
      <Card padding="none">
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="icon-bg-emerald flex h-8 w-8 items-center justify-center rounded-lg">
              <Sparkles className="h-4 w-4" />
            </span>
            <CardTitle>{t('title')}</CardTitle>
          </div>
          <button
            onClick={() => setShowSettings(true)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors duration-200"
            aria-label={t('settings')}
          >
            <Settings className="h-5 w-5" />
          </button>
        </CardHeader>

        <CardContent>
          {brief ? (
            <>
              <Typography variant="bodySm" className="whitespace-pre-wrap text-slate-700">
                {brief.narrative}
              </Typography>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <Typography variant="caption" className="text-slate-400">
                  {t('regenerateLimit')}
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
            </>
          ) : (
            <Typography variant="bodySm" className="text-slate-400">
              {t('notReady', { time: '6' })}
            </Typography>
          )}
        </CardContent>
      </Card>

      {showSettings && <BriefSettingsModal onClose={() => setShowSettings(false)} />}
    </>
  );
}
