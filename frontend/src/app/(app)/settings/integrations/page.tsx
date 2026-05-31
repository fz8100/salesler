'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';

interface GmailIntegration {
  workspaceId: string;
  type: string;
  userId: string;
  email: string;
  status: 'connected' | 'disconnected' | 'error' | 'expired';
  lastSuccessAt?: string;
  lastFailureAt?: string;
  lastError?: string;
  consecutiveFailures: number;
  connectedAt: string;
}

const connectSchema = z.object({
  email: z.string().email().max(320),
  appPassword: z.string().min(1).max(200),
});

type ConnectFormData = z.infer<typeof connectSchema>;

export default function IntegrationsPage() {
  const t = useTranslations('settings.integrations');
  const [integrations, setIntegrations] = useState<GmailIntegration[]>([]);
  const [loading, setLoading] = useState(true);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);

  const loadIntegrations = useCallback(async () => {
    try {
      const res = await apiClient.get<{ integrations: GmailIntegration[] }>(
        '/integrations/gmail/status',
      );
      setIntegrations(res.integrations);
    } catch {
      // Empty state will show
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadIntegrations();
  }, [loadIntegrations]);

  const handleDisconnect = async (email: string) => {
    if (!confirm(t('gmail.confirmDisconnect'))) return;
    setDisconnecting(email);
    try {
      await apiClient.post(`/integrations/gmail/disconnect?email=${encodeURIComponent(email)}`);
      await loadIntegrations();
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
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-50">
                <svg className="h-6 w-6 text-red-500" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M20 18h-2V9.25L12 13 6 9.25V18H4V6h1.2l6.8 4.25L18.8 6H20m0-2H4c-1.11 0-2 .89-2 2v12a2 2 0 002 2h16a2 2 0 002-2V6a2 2 0 00-2-2z" />
                </svg>
              </div>
              <div>
                <Typography variant="h4">{t('gmail.title')}</Typography>
                <Typography variant="bodySm" className="text-slate-500">
                  {t('gmail.description')}
                </Typography>
              </div>
            </div>
          </div>

          {/* Loading skeleton */}
          {loading && (
            <div className="mt-4 space-y-2">
              <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
              <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
            </div>
          )}

          {/* Connected accounts */}
          {!loading && connectedIntegrations.length > 0 && (
            <div className="mt-4 space-y-3">
              {connectedIntegrations.map((integration) => (
                <div
                  key={integration.email}
                  className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block h-2 w-2 rounded-full ${
                          integration.status === 'connected'
                            ? 'bg-emerald-500'
                            : integration.status === 'error'
                              ? 'bg-amber-500'
                              : 'bg-slate-400'
                        }`}
                      />
                      <Typography variant="bodyMd" className="font-medium">
                        {integration.email}
                      </Typography>
                    </div>
                    {integration.lastSuccessAt && (
                      <Typography variant="bodySm" className="mt-0.5 text-slate-500">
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
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => handleDisconnect(integration.email)}
                    loading={disconnecting === integration.email}
                  >
                    {t('gmail.disconnectButton')}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Connect button */}
          {!loading && (
            <div className="mt-4">
              <Button size="sm" onClick={() => setShowConnectModal(true)}>
                {t('gmail.connectButton')}
              </Button>
            </div>
          )}

          {/* Security note */}
          <Typography variant="bodySm" className="mt-3 text-slate-400">
            {t('gmail.security')}
          </Typography>
        </div>
      </Card>

      {/* Placeholder cards for future integrations */}
      <div className="grid gap-4 sm:grid-cols-2">
        <IntegrationPlaceholder
          name="Google Calendar"
          description="Auto-detect sales meetings and link to deals."
          icon={
            <svg className="h-6 w-6 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 002 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z" />
            </svg>
          }
        />
        <IntegrationPlaceholder
          name="Slack"
          description="Capture DMs and channel mentions as sales activity."
          icon={
            <svg className="h-6 w-6 text-purple-500" viewBox="0 0 24 24" fill="currentColor">
              <path d="M6 15a2 2 0 01-2 2 2 2 0 01-2-2 2 2 0 012-2h2v2zm1 0a2 2 0 012-2 2 2 0 012 2v5a2 2 0 01-2 2 2 2 0 01-2-2v-5zm2-8a2 2 0 01-2-2 2 2 0 012-2 2 2 0 012 2v2H9zm0 1a2 2 0 012 2 2 2 0 01-2 2H4a2 2 0 01-2-2 2 2 0 012-2h5zm8 2a2 2 0 012-2 2 2 0 012 2 2 2 0 01-2 2h-2v-2zm-1 0a2 2 0 01-2 2 2 2 0 01-2-2V5a2 2 0 012-2 2 2 0 012 2v5zm-2 8a2 2 0 012 2 2 2 0 01-2 2 2 2 0 01-2-2v-2h2zm0-1a2 2 0 01-2-2 2 2 0 012-2h5a2 2 0 012 2 2 2 0 01-2 2h-5z" />
            </svg>
          }
        />
      </div>

      {/* Connect Modal */}
      {showConnectModal && (
        <GmailConnectModal
          onClose={() => setShowConnectModal(false)}
          onSuccess={() => {
            setShowConnectModal(false);
            loadIntegrations();
          }}
        />
      )}
    </section>
  );
}

function IntegrationPlaceholder({
  name,
  description,
  icon,
}: {
  name: string;
  description: string;
  icon: React.ReactNode;
}) {
  return (
    <Card className="p-4 opacity-60">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50">
          {icon}
        </div>
        <div>
          <Typography variant="bodyMd" className="font-medium">
            {name}
          </Typography>
          <Typography variant="bodySm" className="text-slate-500">
            {description}
          </Typography>
        </div>
      </div>
      <Typography variant="bodySm" className="mt-3 italic text-slate-400">
        Coming soon
      </Typography>
    </Card>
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
  const [error, setError] = useState('');
  const [testResult, setTestResult] = useState<{
    success: boolean;
    messagesFound?: number;
    errorMessage?: string;
  } | null>(null);
  const [testing, setTesting] = useState(false);
  const [connecting, setConnecting] = useState(false);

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
    setTesting(true);
    try {
      const result = await apiClient.post<{
        success: boolean;
        messagesFound?: number;
        errorCode?: string;
        errorMessage?: string;
      }>('/integrations/gmail/test', data);
      setTestResult(result);
      if (!result.success) {
        setError(result.errorMessage ?? t('errors.connectionFailed'));
      }
    } catch {
      setError(t('errors.generic'));
    } finally {
      setTesting(false);
    }
  };

  const handleConnect = async () => {
    setError('');
    setConnecting(true);
    try {
      const data = getValues();
      await apiClient.post('/integrations/gmail/connect', data);
      onSuccess();
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 409) {
        setError(t('errors.alreadyConnected'));
      } else if (status === 402) {
        setError('Account limit reached. Upgrade your plan to connect more Gmail accounts.');
      } else if (status === 502) {
        setError(t('errors.connectionFailed'));
      } else {
        setError(t('errors.generic'));
      }
    } finally {
      setConnecting(false);
    }
  };

  const isSubmitting = testing || connecting;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <Typography variant="h3">{t('modal.title')}</Typography>
          <button
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-4 p-4">
          {/* Steps */}
          <div className="rounded-lg bg-slate-50 p-3">
            <Typography variant="bodyMd" className="font-medium">
              {t('modal.step1Title')}
            </Typography>
            <Typography variant="bodySm" className="mt-1 text-slate-500">
              {t('modal.step1Description')}
            </Typography>
            <a
              href="https://myaccount.google.com/security"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-sm text-accent-600 hover:underline"
            >
              {t('modal.step1Link')} &rarr;
            </a>
          </div>

          <div className="rounded-lg bg-slate-50 p-3">
            <Typography variant="bodyMd" className="font-medium">
              {t('modal.step2Title')}
            </Typography>
            <Typography variant="bodySm" className="mt-1 text-slate-500">
              {t('modal.step2Description')}
            </Typography>
            <a
              href="https://myaccount.google.com/apppasswords"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 inline-block text-sm text-accent-600 hover:underline"
            >
              {t('modal.step2Link')} &rarr;
            </a>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit(handleTest)} className="space-y-3">
            <div className="rounded-lg border border-slate-200 p-3">
              <Typography variant="bodyMd" className="mb-3 font-medium">
                {t('modal.step3Title')}
              </Typography>

              {error && (
                <div role="alert" className="mb-3 rounded border border-red-200 bg-red-50 p-3">
                  <Typography variant="bodySm" className="text-red-600">
                    {error}
                  </Typography>
                </div>
              )}

              {testResult?.success && (
                <div className="mb-3 rounded border border-emerald-200 bg-emerald-50 p-3">
                  <Typography variant="bodySm" className="text-emerald-700">
                    Connected — found {testResult.messagesFound?.toLocaleString() ?? 0} messages in
                    your inbox
                  </Typography>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <Typography
                    variant="label"
                    as="label"
                    htmlFor="gmail-email"
                    className="mb-1 block"
                  >
                    {t('modal.emailLabel')}
                  </Typography>
                  <Input
                    id="gmail-email"
                    type="email"
                    placeholder={t('modal.emailPlaceholder')}
                    {...register('email')}
                    error={!!errors.email}
                    disabled={isSubmitting}
                  />
                </div>
                <div>
                  <Typography
                    variant="label"
                    as="label"
                    htmlFor="gmail-password"
                    className="mb-1 block"
                  >
                    {t('modal.passwordLabel')}
                  </Typography>
                  <Input
                    id="gmail-password"
                    type="password"
                    placeholder={t('modal.passwordPlaceholder')}
                    {...register('appPassword')}
                    error={!!errors.appPassword}
                    disabled={isSubmitting}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" type="button" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </Button>
              {testResult?.success ? (
                <Button type="button" onClick={handleConnect} loading={connecting}>
                  {connecting ? t('modal.submitting') : t('modal.submit')}
                </Button>
              ) : (
                <Button type="submit" loading={testing}>
                  {testing ? t('modal.testingConnection') : 'Test Connection'}
                </Button>
              )}
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
