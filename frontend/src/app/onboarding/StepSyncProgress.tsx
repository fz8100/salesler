'use client';

import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { useStartSyncMutation } from '@/store/api/onboardingApi';
import { useAppSelector } from '@/store/hooks';
import { useRealtime } from '@/hooks/useRealtime';
import Typography from '@/components/Typography';
import Button from '@/components/Button';

interface StepSyncProgressProps {
  onNext: () => void;
  onSkip: () => void;
  advancing?: boolean;
}

export default function StepSyncProgress({ onNext, onSkip, advancing }: StepSyncProgressProps) {
  const t = useTranslations('onboarding.steps.syncProgress');
  const [startSync] = useStartSyncMutation();
  const user = useAppSelector((s) => s.auth.user);
  const wsChannel = user?.workspaceId ? `workspace:${user.workspaceId}` : 'none';
  const [status, setStatus] = useState<'idle' | 'syncing' | 'complete' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState('');

  // Listen for real-time sync events
  useRealtime(wsChannel, (event) => {
    if (event.type === 'sync.started' || event.type === 'sync:started') {
      setStatus('syncing');
      setProgress(10);
      setMessage(t('scanning'));
    } else if (event.type === 'sync.progress' || event.type === 'sync:progress') {
      const pct = (event as { percent?: number }).percent ?? progress;
      setProgress(pct);
      setMessage((event as { message?: string }).message ?? t('processing'));
    } else if (event.type === 'sync.complete' || event.type === 'sync:complete') {
      setStatus('complete');
      setProgress(100);
      setMessage(t('done'));
    } else if (event.type === 'sync.error' || event.type === 'sync:error') {
      setStatus('error');
      setMessage(t('errorMessage'));
    }
  });

  const handleStart = async () => {
    setStatus('syncing');
    setProgress(5);
    setMessage(t('starting'));
    try {
      await startSync().unwrap();
    } catch {
      setStatus('error');
      setMessage(t('errorMessage'));
    }
  };

  // Auto-advance after sync complete
  useEffect(() => {
    if (status === 'complete') {
      const timer = setTimeout(onNext, 2000);
      return () => clearTimeout(timer);
    }
  }, [status, onNext]);

  return (
    <div className="space-y-6 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-50">
        {status === 'syncing' && <Loader2 className="h-8 w-8 animate-spin text-primary-500" />}
        {status === 'complete' && <CheckCircle className="h-8 w-8 text-emerald-500" />}
        {status === 'error' && <AlertCircle className="h-8 w-8 text-red-500" />}
        {status === 'idle' && <Typography variant="displayMd" as="span">📧</Typography>}
      </div>

      <div>
        <Typography variant="h2" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodySm" className="text-neutral-500">
          {status === 'idle' ? t('subtitle') : message}
        </Typography>
      </div>

      {/* Progress bar */}
      {(status === 'syncing' || status === 'complete') && (
        <div className="mx-auto w-full max-w-xs">
          <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
            <div
              className="h-full rounded-full bg-primary-500 transition-all duration-500"
              style={{ width: `${progress}%` }}
            />
          </div>
          <Typography variant="caption" className="mt-1 text-neutral-400">
            {progress}%
          </Typography>
        </div>
      )}

      <div className="space-y-3">
        {status === 'idle' && (
          <Button onClick={handleStart} className="w-full">
            {t('cta')}
          </Button>
        )}
        {status === 'error' && (
          <Button onClick={handleStart} className="w-full">
            {t('retry')}
          </Button>
        )}
        {status === 'complete' && (
          <Button onClick={onNext} className="w-full">
            {t('continue')}
          </Button>
        )}
        {status !== 'complete' && (
          <button
            type="button"
            onClick={onSkip}
            className="text-sm text-neutral-400 transition-all duration-200 hover:text-neutral-600"
          >
            {t('skip')}
          </button>
        )}
      </div>
    </div>
  );
}
