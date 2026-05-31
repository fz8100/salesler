'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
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
  const user = getUser();
  const canEdit = user?.tier !== 'free';

  const [voice, setVoice] = useState<BrandVoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const loadVoice = useCallback(async () => {
    setLoadError(false);
    setLoading(true);
    try {
      const data = await apiClient.get<BrandVoiceData>('/workspaces/brand-voice');
      setVoice(data);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVoice();
  }, [loadVoice]);

  if (loading) {
    return (
      <div className="max-w-2xl space-y-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-100" />
        <div className="h-64 animate-pulse rounded-xl bg-slate-100" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-2xl space-y-4" role="alert">
        <Typography variant="h2">{t('title')}</Typography>
        <Typography variant="bodySm" className="text-red-600">
          {t('errors.generic')}
        </Typography>
        <Button variant="ghost" size="sm" onClick={loadVoice}>
          {tCommon('actions.retry')}
        </Button>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div className="max-w-2xl space-y-6">
        <Typography variant="h2">{t('upgradeTitle')}</Typography>
        <Card className="p-6">
          <Typography variant="bodySm" className="text-slate-500">
            {t('upgradeDescription')}
          </Typography>
          <Button
            variant="primary"
            size="sm"
            className="mt-4"
            onClick={() => { window.location.href = '/settings'; }}
          >
            {t('upgradeCta')}
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Typography variant="h2">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('description')}
        </Typography>
      </div>
      <BrandVoiceForm voice={voice} onUpdate={setVoice} />
    </div>
  );
}
