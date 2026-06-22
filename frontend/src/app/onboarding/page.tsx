'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  useGetOnboardingQuery,
  useAdvanceOnboardingMutation,
  useCompleteOnboardingMutation,
} from '@/store/api/onboardingApi';
import { useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import StepConnectEmail from './StepConnectEmail';
import StepConnectCalendar from './StepConnectCalendar';
import StepSyncProgress from './StepSyncProgress';
import StepDealReview from './StepDealReview';

const TOTAL_STEPS = 6;

export default function OnboardingPage() {
  const router = useRouter();
  const t = useTranslations('onboarding');
  const user = useAppSelector((s) => s.auth.user);

  const [currentStep, setCurrentStep] = useState(0);
  const [advancing, setAdvancing] = useState(false);

  const { data: progress, isLoading: loading, isError } = useGetOnboardingQuery();
  const [advanceOnboarding] = useAdvanceOnboardingMutation();
  const [completeOnboarding] = useCompleteOnboardingMutation();

  useEffect(() => {
    if (!loading) {
      if (isError) {
        // If not authenticated, redirect to login
        router.push('/login');
        return;
      }
      if (progress?.completed) {
        router.push('/dashboard');
        return;
      }
      if (progress?.step !== undefined) {
        setCurrentStep(progress.step);
      }
    }
  }, [progress, loading, isError, router]);

  const handleAdvance = async () => {
    setAdvancing(true);
    try {
      const result = await advanceOnboarding().unwrap();
      if (result.completed) {
        router.push('/dashboard');
      } else {
        setCurrentStep(result.step);
      }
    } catch {
      toast.error(t('advanceError'));
    } finally {
      setAdvancing(false);
    }
  };

  const handleComplete = async () => {
    setAdvancing(true);
    try {
      await completeOnboarding().unwrap();
      router.push('/dashboard');
    } catch {
      toast.error(t('advanceError'));
    } finally {
      setAdvancing(false);
    }
  };

  const handleSkip = async () => {
    await handleComplete();
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-neutral-50 to-primary-50/30">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-neutral-50 to-primary-50/30 p-4">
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
              className={`h-2 rounded-full transition-all duration-300 ${
                i <= currentStep
                  ? 'w-8 bg-primary-500'
                  : 'w-2 bg-neutral-200'
              }`}
            />
          ))}
        </div>
        <Typography variant="caption" className="mt-2">
          {t('stepOf', { current: currentStep + 1, total: TOTAL_STEPS })}
        </Typography>
      </div>

      {/* Step content */}
      <Card variant="default" className="w-full max-w-lg p-8">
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
            advancing={advancing}
          />
        )}
        {currentStep === 2 && (
          <StepConnectCalendar
            onNext={handleAdvance}
            onSkip={handleAdvance}
            advancing={advancing}
          />
        )}
        {currentStep === 3 && (
          <StepSyncProgress
            onNext={handleAdvance}
            onSkip={handleAdvance}
            advancing={advancing}
          />
        )}
        {currentStep === 4 && (
          <StepDealReview
            onNext={handleAdvance}
            onSkip={handleAdvance}
            advancing={advancing}
          />
        )}
        {currentStep === 5 && (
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
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-50">
        <Typography variant="displayMd" as="span">👋</Typography>
      </div>
      <div>
        <Typography variant="h2" className="mb-2">
          {t('title', { name })}
        </Typography>
        <Typography variant="bodySm" className="text-neutral-500">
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
          className="text-sm text-neutral-400 hover:text-neutral-600 transition-all duration-200"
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
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-50">
        <Typography variant="displayMd" as="span">🎉</Typography>
      </div>
      <div>
        <Typography variant="h2" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodySm" className="text-neutral-500">
          {t('subtitle')}
        </Typography>
      </div>
      <Button onClick={onFinish} loading={loading} className="w-full">
        {t('cta')}
      </Button>
    </div>
  );
}
