'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

const TOTAL_STEPS = 4;

interface OnboardingProgress {
  step: number;
  completed: boolean;
  completedAt: string | null;
}

export default function OnboardingPage() {
  const router = useRouter();
  const t = useTranslations('onboarding');
  const user = getUser();

  const [currentStep, setCurrentStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);

  const loadProgress = useCallback(async () => {
    try {
      const progress = await apiClient.get<OnboardingProgress>('/onboarding');
      if (progress.completed) {
        router.push('/dashboard');
        return;
      }
      setCurrentStep(progress.step);
    } catch {
      // If not authenticated, redirect to login
      router.push('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  const handleAdvance = async () => {
    setAdvancing(true);
    try {
      const result = await apiClient.post<{ step: number; completed: boolean }>(
        '/onboarding/advance',
      );
      if (result.completed) {
        router.push('/dashboard');
      } else {
        setCurrentStep(result.step);
      }
    } catch {
      // Silently fail
    } finally {
      setAdvancing(false);
    }
  };

  const handleComplete = async () => {
    setAdvancing(true);
    try {
      await apiClient.post('/onboarding/complete');
      router.push('/dashboard');
    } catch {
      // Silently fail
    } finally {
      setAdvancing(false);
    }
  };

  const handleSkip = async () => {
    await handleComplete();
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-slate-50 p-4">
      {/* Logo + progress */}
      <div className="mb-8 text-center">
        <Typography variant="h2" className="mb-4">
          Salesler
        </Typography>
        {/* Progress dots */}
        <div className="flex items-center justify-center gap-2">
          {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
            <div
              key={i}
              className={`h-2 rounded-full transition-all ${
                i <= currentStep
                  ? 'w-8 bg-accent-500'
                  : 'w-2 bg-slate-200'
              }`}
            />
          ))}
        </div>
        <Typography variant="caption" className="mt-2">
          {t('stepOf', { current: currentStep + 1, total: TOTAL_STEPS })}
        </Typography>
      </div>

      {/* Step content */}
      <Card variant="raised" className="w-full max-w-lg p-8">
        {currentStep === 0 && (
          <StepWelcome
            name={user?.name?.split(' ')[0] ?? ''}
            onNext={handleAdvance}
            onSkip={handleSkip}
            loading={advancing}
          />
        )}
        {currentStep === 1 && (
          <StepConnectEmail
            onNext={handleAdvance}
            onSkip={handleAdvance}
            loading={advancing}
          />
        )}
        {currentStep === 2 && (
          <StepConnectCalendar
            onNext={handleAdvance}
            onSkip={handleAdvance}
            loading={advancing}
          />
        )}
        {currentStep === 3 && (
          <StepComplete
            onFinish={handleComplete}
            loading={advancing}
          />
        )}
      </Card>
    </main>
  );
}

function StepWelcome({
  name,
  onNext,
  onSkip,
  loading,
}: {
  name: string;
  onNext: () => void;
  onSkip: () => void;
  loading: boolean;
}) {
  const t = useTranslations('onboarding.steps.welcome');

  return (
    <div className="space-y-6 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent-50">
        <Typography variant="displayMd" as="span">👋</Typography>
      </div>
      <div>
        <Typography variant="h2" className="mb-2">
          {t('title', { name })}
        </Typography>
        <Typography variant="bodySm" className="text-slate-500">
          {t('subtitle')}
        </Typography>
      </div>
      <div className="space-y-3">
        <Button onClick={onNext} loading={loading} className="w-full">
          {t('cta')}
        </Button>
        <button
          type="button"
          onClick={onSkip}
          className="text-sm text-slate-400 hover:text-slate-600"
        >
          {t('skip')}
        </button>
      </div>
    </div>
  );
}

function StepConnectEmail({
  onNext,
  onSkip,
  loading,
}: {
  onNext: () => void;
  onSkip: () => void;
  loading: boolean;
}) {
  const t = useTranslations('onboarding.steps.connectEmail');

  return (
    <div className="space-y-6 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent-50">
        <Typography variant="displayMd" as="span">📧</Typography>
      </div>
      <div>
        <Typography variant="h2" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodySm" className="text-slate-500">
          {t('subtitle')}
        </Typography>
      </div>
      {/* Placeholder for Sprint 8 Gmail integration */}
      <Card variant="flat" className="p-4">
        <Typography variant="bodySm" className="text-slate-400">
          {t('comingSoon')}
        </Typography>
      </Card>
      <div className="space-y-3">
        <Button onClick={onNext} loading={loading} className="w-full" variant="secondary">
          {t('skip')}
        </Button>
        <button
          type="button"
          onClick={onSkip}
          className="text-sm text-slate-400 hover:text-slate-600"
        >
          {t('skip')}
        </button>
      </div>
    </div>
  );
}

function StepConnectCalendar({
  onNext,
  onSkip,
  loading,
}: {
  onNext: () => void;
  onSkip: () => void;
  loading: boolean;
}) {
  const t = useTranslations('onboarding.steps.connectCalendar');

  return (
    <div className="space-y-6 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent-50">
        <Typography variant="displayMd" as="span">📅</Typography>
      </div>
      <div>
        <Typography variant="h2" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodySm" className="text-slate-500">
          {t('subtitle')}
        </Typography>
      </div>
      {/* Placeholder for Calendar integration */}
      <Card variant="flat" className="p-4">
        <Typography variant="bodySm" className="text-slate-400">
          {t('comingSoon')}
        </Typography>
      </Card>
      <div className="space-y-3">
        <Button onClick={onNext} loading={loading} className="w-full" variant="secondary">
          {t('skip')}
        </Button>
        <button
          type="button"
          onClick={onSkip}
          className="text-sm text-slate-400 hover:text-slate-600"
        >
          {t('skip')}
        </button>
      </div>
    </div>
  );
}

function StepComplete({
  onFinish,
  loading,
}: {
  onFinish: () => void;
  loading: boolean;
}) {
  const t = useTranslations('onboarding.steps.complete');

  return (
    <div className="space-y-6 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-accent-50">
        <Typography variant="displayMd" as="span">🎉</Typography>
      </div>
      <div>
        <Typography variant="h2" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodySm" className="text-slate-500">
          {t('subtitle')}
        </Typography>
      </div>
      <Button onClick={onFinish} loading={loading} className="w-full">
        {t('cta')}
      </Button>
    </div>
  );
}
