'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Card from '@/components/Card';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { apiClient } from '@/lib/apiClient';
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
  const [regenerating, setRegenerating] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const canAccessBrief = tier === 'pro' || tier === 'team';

  if (!canAccessBrief) {
    return (
      <Card variant="ambient" className="p-6">
        <Typography variant="h3">{t('upgradeTitle')}</Typography>
        <Typography variant="bodySm" className="mt-2 text-slate-500">
          {t('upgradeDescription')}
        </Typography>
        <Button variant="primary" size="sm" className="mt-4" onClick={() => window.location.href = '/settings'}>
          {t('upgradeCta')}
        </Button>
      </Card>
    );
  }

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      await apiClient.post('/dashboard/brief/regenerate');
      onRegenerate();
    } catch {
      // handled
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <>
      <Card variant="ambient" className="p-6">
        <div className="flex items-center justify-between">
          <Typography variant="h3">{t('title')}</Typography>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSettings(true)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label={t('settings')}
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.212-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
              </svg>
            </button>
          </div>
        </div>

        {brief ? (
          <>
            <Typography variant="bodySm" className="mt-4 whitespace-pre-wrap text-slate-700">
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
              >
                {brief.regenerateCount >= 3 ? t('limitReached') : t('regenerate')}
              </Button>
            </div>
          </>
        ) : (
          <Typography variant="bodySm" className="mt-4 text-slate-400">
            {t('notReady', { time: '6' })}
          </Typography>
        )}
      </Card>

      {showSettings && <BriefSettingsModal onClose={() => setShowSettings(false)} />}
    </>
  );
}
