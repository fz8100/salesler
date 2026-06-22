'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { CheckCircle } from 'lucide-react';
import {
  useGetCalendarStatusQuery,
  useLazyGetCalendarAuthUrlQuery,
} from '@/store/api/integrationsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';

export default function StepConnectCalendar({
  onNext,
  onSkip,
  advancing,
}: {
  onNext: () => void;
  onSkip: () => void;
  advancing?: boolean;
}) {
  const t = useTranslations('onboarding.steps.connectCalendar');
  const searchParams = useSearchParams();
  const [error, setError] = useState('');

  const { data: calendarStatus } = useGetCalendarStatusQuery();
  const [triggerAuthUrl, { isFetching: connecting }] = useLazyGetCalendarAuthUrlQuery();

  const connectedEmail = calendarStatus?.connected && calendarStatus?.email ? calendarStatus.email : '';

  // Check for OAuth error in URL
  useEffect(() => {
    const errorParam = searchParams.get('error');
    if (errorParam) {
      if (errorParam === 'access_denied') {
        setError(t('errors.denied'));
      } else {
        setError(t('errors.generic'));
      }
    }
  }, [searchParams, t]);

  const handleConnect = async () => {
    setError('');
    try {
      const result = await triggerAuthUrl({
        redirectTo: window.location.origin + '/onboarding',
      }).unwrap();
      window.location.href = result.url;
    } catch {
      setError(t('errors.generic'));
    }
  };

  // Connected state
  if (connectedEmail) {
    return (
      <div className="space-y-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-50">
          <CheckCircle className="h-8 w-8 text-primary-500" />
        </div>
        <div>
          <Typography variant="h2" className="mb-2">
            {t('connected')}
          </Typography>
          <Typography variant="bodySm" className="text-primary-600">
            {t('connectedAs', { email: connectedEmail })}
          </Typography>
        </div>
        <Button onClick={onNext} className="w-full">
          {t('cta')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-50">
        <Typography variant="displayMd" as="span">📅</Typography>
      </div>
      <div>
        <Typography variant="h2" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodySm" className="text-neutral-500">
          {t('subtitle')}
        </Typography>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">
            {error}
          </Typography>
        </div>
      )}

      <div className="space-y-3">
        <Button onClick={handleConnect} loading={connecting} className="w-full">
          {connecting ? t('connecting') : t('connectButton')}
        </Button>
        <button
          type="button"
          onClick={onSkip}
          className="block w-full text-sm text-neutral-400 hover:text-neutral-600 transition-all duration-200"
        >
          {t('skip')}
        </button>
      </div>
    </div>
  );
}
