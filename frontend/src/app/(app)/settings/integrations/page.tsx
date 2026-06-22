'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, X } from 'lucide-react';
import {
  useGetGmailStatusQuery,
  useTestGmailConnectionMutation,
  useConnectGmailMutation,
  useDisconnectGmailMutation,
  type GmailIntegration,
} from '@/store/api/integrationsApi';
import { useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import UpgradeModal from '@/components/UpgradeModal';
import CalendarIntegration from './CalendarIntegration';
import SlackIntegration from './SlackIntegration';

const connectSchema = z.object({
  email: z.string().email().max(320),
  appPassword: z.string().min(1).max(200),
});

type ConnectFormData = z.infer<typeof connectSchema>;

export default function IntegrationsPage() {
  const t = useTranslations('settings.integrations');
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState<string | null>(null);

  const { data: gmailData, isLoading: loading } = useGetGmailStatusQuery();
  const [disconnectGmail] = useDisconnectGmailMutation();

  // The API returns GmailIntegration[] directly; use as-is
  const integrations: GmailIntegration[] = gmailData?.integrations ?? [];

  const handleDisconnect = async (email: string) => {
    setDisconnecting(email);
    setShowDisconnectConfirm(null);
    try {
      await disconnectGmail(email).unwrap();
    } catch {
      // Error will be visible from status
    } finally {
      setDisconnecting(null);
    }
  };

  const connectedIntegrations = integrations.filter((i) => i.status !== 'disconnected');

  return (
    <section>
      <Typography variant="h2" className="mb-6">
        {t('title')}
      </Typography>

      {/* Gmail Card */}
      <Card className="mb-6">
        <div className="p-6">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50">
                <Mail className="h-6 w-6 text-red-500" />
              </div>
              <div>
                <Typography variant="h4">{t('gmail.title')}</Typography>
                <Typography variant="bodySm" className="text-neutral-500">
                  {t('gmail.description')}
                </Typography>
              </div>
            </div>
          </div>

          {/* Loading skeleton */}
          {loading && (
            <div className="mt-4 space-y-2">
              <div className="h-4 w-48 animate-shimmer rounded-xl bg-neutral-100" />
              <div className="h-4 w-32 animate-shimmer rounded-xl bg-neutral-100" />
            </div>
          )}

          {/* Connected accounts */}
          {!loading && connectedIntegrations.length > 0 && (
            <div className="mt-4 space-y-3">
              {connectedIntegrations.map((integration) => (
                <div
                  key={integration.email}
                  className="flex items-center justify-between rounded-xl border-2 border-neutral-200 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          integration.status === 'active'
                            ? 'success'
                            : integration.status === 'error'
                              ? 'warning'
                              : 'default'
                        }
                        dot
                        size="sm"
                      >
                        {integration.status === 'active'
                          ? t('connected')
                          : integration.status === 'error'
                            ? t('error')
                            : t('inactive')}
                      </Badge>
                      <Typography variant="bodyMd" className="font-medium">
                        {integration.email}
                      </Typography>
                    </div>
                    {integration.lastSuccessAt && (
                      <Typography variant="bodySm" className="mt-0.5 text-neutral-500">
                        {t('gmail.lastSync', {
                          time: new Date(integration.lastSuccessAt).toLocaleString(),
                        })}
                      </Typography>
                    )}
                    {integration.status === 'error' && integration.lastError && (
                      <Typography variant="bodySm" className="mt-0.5 text-amber-600">
                        {integration.lastError}
                      </Typography>
                    )}
                  </div>
                  <div>
                    {showDisconnectConfirm === integration.email ? (
                      <div className="flex items-center gap-2">
                        <Typography variant="bodySm" className="text-neutral-600">
                          {t('gmail.confirmDisconnect')}
                        </Typography>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDisconnect(integration.email)}
                          loading={disconnecting === integration.email}
                        >
                          {t('gmail.disconnectButton')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setShowDisconnectConfirm(null)}
                          disabled={disconnecting === integration.email}
                        >
                          {t('gmail.cancelDisconnect')}
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="danger"
                        size="sm"
                        className="active:scale-95"
                        onClick={() => setShowDisconnectConfirm(integration.email)}
                        loading={disconnecting === integration.email}
                      >
                        {t('gmail.disconnectButton')}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Connect button */}
          {!loading && (
            <div className="mt-4">
              <Button size="sm" className="active:scale-95" onClick={() => setShowConnectModal(true)}>
                {t('gmail.connectButton')}
              </Button>
            </div>
          )}

          {/* Security note */}
          <Typography variant="bodySm" className="mt-3 text-neutral-400">
            {t('gmail.security')}
          </Typography>
        </div>
      </Card>

      {/* Google Calendar */}
      <div className="mb-6">
        <CalendarIntegration />
      </div>

      {/* Slack */}
      <div className="mb-6">
        <SlackIntegration />
      </div>

      {/* Connect Modal */}
      {showConnectModal && (
        <GmailConnectModal
          onClose={() => setShowConnectModal(false)}
          onSuccess={() => {
            setShowConnectModal(false);
          }}
        />
      )}
    </section>
  );
}

function GmailConnectModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const t = useTranslations('settings.integrations.gmail');
  const tIntegrations = useTranslations('settings.integrations');
  const user = useAppSelector((s) => s.auth.user);
  const [error, setError] = useState('');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    messagesFound?: number;
    errorMessage?: string;
  } | null>(null);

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
      onSuccess();
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 409) {
        setError(t('errors.alreadyConnected'));
      } else if (status === 402) {
        setShowUpgradeModal(true);
      } else if (status === 502) {
        setError(t('errors.connectionFailed'));
      } else {
        setError(t('errors.generic'));
      }
    }
  };

  const isSubmitting = testing || connecting;

  if (showUpgradeModal) {
    return (
      <UpgradeModal
        open
        onClose={onClose}
        title={t('errors.accountLimit')}
        description={tIntegrations('connectMore')}
        currentTier={(user?.tier ?? 'free') as 'free' | 'solo' | 'team'}
      />
    );
  }

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel="Connect Gmail account" maxWidth="max-w-lg">
        <div className="flex items-center justify-between border-b border-neutral-200 p-4">
          <Typography variant="h3">{t('modal.title')}</Typography>
          <button
            onClick={onClose}
            aria-label={tIntegrations('close')}
            className="min-h-11 min-w-11 rounded-xl p-1 text-neutral-400 transition-all duration-200 hover:bg-neutral-100 hover:text-neutral-600 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          {/* Steps */}
          <div className="rounded-xl bg-neutral-50 p-3">
            <Typography variant="bodyMd" className="font-medium">
              {t('modal.step1Title')}
            </Typography>
            <Typography variant="bodySm" className="mt-1 text-neutral-500">
              {t('modal.step1Description')}
            </Typography>
            <a
              href="https://myaccount.google.com/security"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-sm text-primary-600 hover:underline"
            >
              {t('modal.step1Link')} &rarr;
            </a>
          </div>

          <div className="rounded-xl bg-neutral-50 p-3">
            <Typography variant="bodyMd" className="font-medium">
              {t('modal.step2Title')}
            </Typography>
            <Typography variant="bodySm" className="mt-1 text-neutral-500">
              {t('modal.step2Description')}
            </Typography>
            <a
              href="https://myaccount.google.com/apppasswords"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-sm text-primary-600 hover:underline"
            >
              {t('modal.step2Link')} &rarr;
            </a>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit(handleTest)} className="space-y-3">
            <div className="rounded-xl border-2 border-neutral-200 p-3">
              <Typography variant="bodyMd" className="mb-3 font-medium">
                {t('modal.step3Title')}
              </Typography>

              {error && (
                <div role="alert" className="mb-3 rounded-xl border-2 border-red-200 bg-red-50 p-3">
                  <Typography variant="bodySm" className="text-red-600">
                    {error}
                  </Typography>
                </div>
              )}

              {testResult?.success && (
                <div className="mb-3 rounded-xl border-2 border-primary-200 bg-primary-50 p-3">
                  <Typography variant="bodySm" className="text-primary-700">
                    {t('testSuccess', { count: testResult.messagesFound?.toLocaleString() ?? '0' })}
                  </Typography>
                </div>
              )}

              <div className="space-y-3">
                <Input
                  id="gmail-email"
                  type="email"
                  label={t('modal.emailLabel')}
                  placeholder={t('modal.emailPlaceholder')}
                  {...register('email')}
                  error={errors.email ? String(errors.email.message || '') : undefined}
                  disabled={isSubmitting}
                />
                <Input
                  id="gmail-password"
                  type="password"
                  label={t('modal.passwordLabel')}
                  placeholder={t('modal.passwordPlaceholder')}
                  {...register('appPassword')}
                  error={errors.appPassword ? String(errors.appPassword.message || '') : undefined}
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" type="button" className="active:scale-95" onClick={onClose} disabled={isSubmitting}>
                {t('cancelButton')}
              </Button>
              {testResult?.success ? (
                <Button type="button" className="active:scale-95" onClick={handleConnect} loading={connecting}>
                  {connecting ? t('modal.submitting') : t('modal.submit')}
                </Button>
              ) : (
                <Button type="submit" className="active:scale-95" loading={testing}>
                  {testing ? t('modal.testingConnection') : t('testButton')}
                </Button>
              )}
            </div>
          </form>
        </div>
    </ResponsiveDialog>
  );
}
