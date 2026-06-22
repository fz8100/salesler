'use client';

import { useState, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { AlertCircle } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { useGetBrandVoiceQuery } from '@/store/api/settingsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import UpgradeModal from '@/components/UpgradeModal';
import BrandVoiceForm from './BrandVoiceForm';

interface BrandVoiceData {
  tone: string;
  description?: string;
  samples: [string, string, string];
  industry?: string;
  customerType?: string;
  lastUpdatedAt: string;
}

export default function BrandVoiceSettingsPage() {
  const t = useTranslations('settings.brandVoice');
  const tCommon = useTranslations('common');
  const user = useAppSelector((s) => s.auth.user);
  const canEdit = user?.tier !== 'free';
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [voice, setVoice] = useState<BrandVoiceData | null>(null);
  const initialized = useRef(false);

  const { data: rawVoice, isLoading: loading, isError: loadError, refetch } = useGetBrandVoiceQuery();

  const currentVoice: BrandVoiceData | null = rawVoice
    ? {
        tone: rawVoice.tone,
        description: rawVoice.description,
        samples: rawVoice.samples,
        industry: rawVoice.industry,
        customerType: rawVoice.customerType,
        lastUpdatedAt: rawVoice.lastUpdatedAt ?? '',
      }
    : null;

  useEffect(() => {
    if (currentVoice && !initialized.current) {
      setVoice(currentVoice);
      initialized.current = true;
    }
  }, [currentVoice]);

  if (loading) {
    return (
      <div className="max-w-2xl space-y-6">
        <div className="h-8 w-48 animate-shimmer rounded-xl bg-neutral-100" />
        <div className="h-64 animate-shimmer rounded-xl bg-neutral-100" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-2xl space-y-4" role="alert">
        <Typography variant="h2">{t('title')}</Typography>
        <div className="flex items-center gap-2 rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
          <Typography variant="bodySm" className="text-red-600">
            {t('errors.generic')}
          </Typography>
        </div>
        <Button variant="ghost" size="sm" onClick={() => refetch()} className="active:scale-95 transition-all duration-200">
          {tCommon('actions.retry')}
        </Button>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="max-w-2xl space-y-6">
        <Typography variant="h2">{t('upgradeTitle')}</Typography>
        <Card className="rounded-xl p-6">
          {/* S16.05: Show current tone preset in read-only mode */}
          <div className="mb-4 rounded-lg bg-neutral-50 p-3">
            <Typography variant="bodyXs" className="text-neutral-500">{t('currentTone')}</Typography>
            <Typography variant="bodySm" className="font-medium text-neutral-700 capitalize">
              {voice?.tone ?? t('professional')}
            </Typography>
          </div>
          <Typography variant="bodySm" className="text-neutral-500">
            {t('upgradeDescription')}
          </Typography>
          <Button
            variant="primary"
            size="sm"
            className="mt-4 active:scale-95 transition-all duration-200"
            onClick={() => setShowUpgrade(true)}
          >
            {t('upgradeCta')}
          </Button>
        </Card>
        <UpgradeModal
          open={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          feature="brand_voice_tuning"
          currentTier="free"
        />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Typography variant="h2">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-neutral-500">
          {t('description')}
        </Typography>
      </div>
      <BrandVoiceForm voice={voice} onUpdate={(updated) => setVoice(updated)} />
    </div>
  );
}
