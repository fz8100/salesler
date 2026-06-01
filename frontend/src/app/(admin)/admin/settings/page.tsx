'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Card from '@/components/Card';

interface SystemInfo {
  superadmins: { userId: string; email: string }[];
  stage: string;
  gitSha: string;
}

interface HealthCheck {
  ddb: 'ok' | 'error';
  eventbridge: 'ok' | 'error';
  ses: 'ok' | 'error';
  anthropic: 'ok' | 'error';
}

export default function AdminSettingsPage() {
  const t = useTranslations('admin.settings');
  const te = useTranslations('admin.errors');

  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null);
  const [health, setHealth] = useState<HealthCheck | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [info, h] = await Promise.all([
        apiClient.get<SystemInfo>('/admin/system/superadmins'),
        apiClient.get<HealthCheck>('/admin/system/health'),
      ]);
      setSystemInfo(info);
      setHealth(h);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) {
    return (
      <section className="space-y-4 p-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <div className="h-32 animate-pulse rounded-xl bg-slate-200" />
      </section>
    );
  }

  if (error) {
    return (
      <section className="p-6">
        <Typography variant="bodyMd" className="text-red-500" role="alert">
          {te('loadFailed')}
        </Typography>
      </section>
    );
  }

  return (
    <section className="max-w-2xl space-y-6 p-6">
      <Typography variant="h1">{t('title')}</Typography>

      {/* Superadmins */}
      {systemInfo && (
        <Card className="p-4">
          <Typography variant="h4" className="mb-3">{t('superadmins')}</Typography>
          <ul className="space-y-2">
            {systemInfo.superadmins.map((sa) => (
              <li key={sa.userId} className="flex items-center justify-between rounded bg-slate-50 px-3 py-2">
                <Typography variant="bodySm">{sa.email}</Typography>
                <Typography variant="bodyXs" className="text-slate-400">{sa.userId}</Typography>
              </li>
            ))}
          </ul>
          <Typography variant="bodyXs" className="mt-3 text-slate-400">
            {t('superadminsNote')}
          </Typography>
        </Card>
      )}

      {/* System Info */}
      {systemInfo && (
        <Card className="p-4">
          <Typography variant="h4" className="mb-3">{t('system')}</Typography>
          <dl className="space-y-2">
            <div className="flex justify-between">
              <Typography variant="label" as="dt">{t('stage')}</Typography>
              <Typography variant="bodySm" as="dd" className="capitalize">{systemInfo.stage}</Typography>
            </div>
            <div className="flex justify-between">
              <Typography variant="label" as="dt">{t('gitSha')}</Typography>
              <Typography variant="code" as="dd">{systemInfo.gitSha.slice(0, 8)}</Typography>
            </div>
          </dl>
        </Card>
      )}

      {/* Health Checks */}
      {health && (
        <Card className="p-4">
          <Typography variant="h4" className="mb-3">{t('health')}</Typography>
          <dl className="space-y-2">
            {(Object.entries(health) as [string, string][]).map(([service, status]) => (
              <div key={service} className="flex items-center justify-between">
                <Typography variant="label" as="dt" className="uppercase">{service}</Typography>
                <Typography
                  variant="bodyXs"
                  as="dd"
                  className={`rounded-full px-2 py-0.5 ${
                    status === 'ok' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                  }`}
                >
                  {status === 'ok' ? t('healthy') : t('unhealthy')}
                </Typography>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </section>
  );
}
