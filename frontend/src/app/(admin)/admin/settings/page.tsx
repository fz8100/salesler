'use client';

import { useTranslations } from 'next-intl';
import { useGetSystemInfoQuery, useGetSystemHealthQuery } from '@/store/api/adminApi';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Badge from '@/components/Badge';
import { Shield, Settings } from 'lucide-react';

export default function AdminSettingsPage() {
  const t = useTranslations('admin.settings');
  const te = useTranslations('admin.errors');

  const { data: systemInfo, isLoading: infoLoading, isError: infoError } = useGetSystemInfoQuery();
  const { data: health, isLoading: healthLoading, isError: healthError } = useGetSystemHealthQuery();

  const loading = infoLoading || healthLoading;
  const error = infoError || healthError;

  if (loading) {
    return (
      <section className="space-y-4 p-6">
        <div className="h-8 w-48 animate-shimmer rounded-xl bg-slate-200" />
        <div className="h-32 animate-shimmer rounded-xl bg-slate-200" />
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
        <Card className="rounded-xl p-4">
          <div className="mb-3 flex items-center gap-2">
            <Shield className="h-5 w-5 text-slate-500" />
            <Typography variant="h4">{t('superadmins')}</Typography>
          </div>
          <ul className="space-y-2">
            {systemInfo.superadmins.map((sa) => (
              <li key={sa.userId} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 transition-all duration-200">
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
        <Card className="rounded-xl p-4">
          <div className="mb-3 flex items-center gap-2">
            <Settings className="h-5 w-5 text-slate-500" />
            <Typography variant="h4">{t('system')}</Typography>
          </div>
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
        <Card className="rounded-xl p-4">
          <Typography variant="h4" className="mb-3">{t('health')}</Typography>
          <dl className="space-y-2">
            {(Object.entries(health) as [string, string][]).map(([service, status]) => (
              <div key={service} className="flex items-center justify-between">
                <Typography variant="label" as="dt" className="uppercase">{service}</Typography>
                {status === 'ok' ? (
                  <Badge variant="success">{t('healthy')}</Badge>
                ) : (
                  <Badge variant="danger">{t('unhealthy')}</Badge>
                )}
              </div>
            ))}
          </dl>
        </Card>
      )}
    </section>
  );
}
