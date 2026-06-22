'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslations } from 'next-intl';
import {
  useGetGmailStatusQuery,
  useTestGmailConnectionMutation,
  useConnectGmailMutation,
} from '@/store/api/integrationsApi';
import { CheckCircle, Mail, Lock } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';

const connectSchema = z.object({
  email: z.string().email().max(320),
  appPassword: z.string().min(1).max(200),
});

type ConnectFormData = z.infer<typeof connectSchema>;

export default function StepConnectEmail({
  onNext,
  onSkip,
  advancing,
}: {
  onNext: () => void;
  onSkip: () => void;
  advancing?: boolean;
}) {
  const t = useTranslations('onboarding.steps.connectEmail');
  const [error, setError] = useState('');
  const [testResult, setTestResult] = useState<{
    success: boolean;
    messagesFound?: number;
  } | null>(null);

  const { data: gmailStatus } = useGetGmailStatusQuery();
  const [testGmailConnection, { isLoading: testing }] = useTestGmailConnectionMutation();
  const [connectGmail, { isLoading: connecting }] = useConnectGmailMutation();

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<ConnectFormData>({
    resolver: zodResolver(connectSchema),
  });

  const connectedEmail =
    gmailStatus?.integrations?.find((i) => i.status === 'active')?.email ?? '';

  const handleTest = async (data: ConnectFormData) => {
    setError('');
    setTestResult(null);
    try {
      const result = await testGmailConnection(data).unwrap();
      setTestResult(result);
      if (!result.success) {
        setError(result.errorMessage ?? t('errors.connectionFailed'));
      }
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleConnect = async () => {
    setError('');
    try {
      const data = getValues();
      await connectGmail(data).unwrap();
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 409) {
        setError(t('errors.alreadyConnected'));
      } else if (status === 402) {
        setError(t('errors.accountLimit'));
      } else if (status === 502) {
        setError(t('errors.connectionFailed'));
      } else {
        setError(t('errors.generic'));
      }
    }
  };

  const isSubmitting = testing || connecting;

  // Already connected state
  if (connectedEmail) {
    return (
      <div className="space-y-6 text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary-50">
          <CheckCircle className="h-8 w-8 text-primary-500" />
        </div>
        <div>
          <Typography variant="h2" className="mb-2">
            {t('title')}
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
    <div className="space-y-5">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary-50">
          <Typography variant="displayMd" as="span">📧</Typography>
        </div>
        <Typography variant="h2" className="mb-2">
          {t('title')}
        </Typography>
        <Typography variant="bodySm" className="text-neutral-500">
          {t('subtitle')}
        </Typography>
      </div>

      {/* Setup instructions */}
      <div className="rounded-xl bg-neutral-50 p-3">
        <Typography variant="bodyMd" className="font-medium">
          {t('step1Title')}
        </Typography>
        <Typography variant="bodySm" className="mt-1 text-neutral-500">
          {t('step1Description')}
        </Typography>
        <a
          href="https://myaccount.google.com/security"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-sm text-primary-600 hover:underline transition-all duration-200"
        >
          {t('step1Link')} &rarr;
        </a>
      </div>

      <div className="rounded-xl bg-neutral-50 p-3">
        <Typography variant="bodyMd" className="font-medium">
          {t('step2Title')}
        </Typography>
        <Typography variant="bodySm" className="mt-1 text-neutral-500">
          {t('step2Description')}
        </Typography>
        <a
          href="https://myaccount.google.com/apppasswords"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-sm text-primary-600 hover:underline transition-all duration-200"
        >
          {t('step2Link')} &rarr;
        </a>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit(handleTest)} className="space-y-3">
        {error && (
          <div role="alert" className="rounded-xl border-2 border-red-200 bg-red-50 p-3">
            <Typography variant="bodySm" className="text-red-600">
              {error}
            </Typography>
          </div>
        )}

        {testResult?.success && (
          <div className="rounded-xl border-2 border-primary-200 bg-primary-50 p-3">
            <Typography variant="bodySm" className="text-primary-700">
              {t('testSuccess', { count: testResult.messagesFound?.toLocaleString() ?? '0' })}
            </Typography>
          </div>
        )}

        <Input
          id="onb-gmail-email"
          type="email"
          label={t('emailLabel')}
          placeholder={t('emailPlaceholder')}
          leftIcon={<Mail className="h-4 w-4" />}
          {...register('email')}
          error={errors.email?.message ?? (errors.email ? ' ' : undefined)}
          disabled={isSubmitting}
        />
        <Input
          id="onb-gmail-password"
          type="password"
          label={t('passwordLabel')}
          placeholder={t('passwordPlaceholder')}
          leftIcon={<Lock className="h-4 w-4" />}
          {...register('appPassword')}
          error={errors.appPassword?.message ?? (errors.appPassword ? ' ' : undefined)}
          disabled={isSubmitting}
        />

        <div className="space-y-3 pt-1">
          {testResult?.success ? (
            <Button type="button" onClick={handleConnect} loading={connecting} className="w-full">
              {connecting ? t('connecting') : t('connectButton')}
            </Button>
          ) : (
            <Button type="submit" loading={testing} className="w-full">
              {testing ? t('testing') : t('testButton')}
            </Button>
          )}
          <button
            type="button"
            onClick={onSkip}
            className="block w-full text-sm text-neutral-400 hover:text-neutral-600 transition-all duration-200"
          >
            {t('skip')}
          </button>
        </div>
      </form>

      <Typography variant="bodySm" className="text-center text-neutral-400">
        {t('security')}
      </Typography>
    </div>
  );
}
