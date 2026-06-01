'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';

interface Overview {
  workspaces: {
    total: number;
    active: number;
    suspended: number;
    byTier: Record<string, number>;
  };
  users: {
    total: number;
    verified: number;
    unverified: number;
    lockedNow: number;
  };
  mrrEstimate: number;
  pendingIssues: { type: string; count: number; link: string }[];
  recentSignups: { date: string; count: number }[];
  recentActivity: { auditLogId: string; eventType: string; humanDescription?: string; timestamp: string }[];
}

export default function AdminOverviewPage() {
  const t = useTranslations('admin.overview');
  const te = useTranslations('admin.errors');
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await apiClient.get<Overview>('/admin/overview');
      setData(res);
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
      <section className="space-y-6 p-6">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200" />
          ))}
        </div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="p-6">
        <Typography variant="h1" className="mb-4">{t('title')}</Typography>
        <Card className="p-8 text-center">
          <Typography variant="bodyMd" className="text-red-500" role="alert">
            {te('loadFailed')}
          </Typography>
          <Button variant="ghost" size="sm" className="mt-3" onClick={loadData}>
            {te('generic')}
          </Button>
        </Card>
      </section>
    );
  }

  const tiers = Object.entries(data.workspaces.byTier);

  return (
    <section className="space-y-6 p-6">
      <Typography variant="h1">{t('title')}</Typography>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard label={t('totalWorkspaces')} value={data.workspaces.total} href="/admin/workspaces" />
        <MetricCard label={t('activeWorkspaces')} value={data.workspaces.active} />
        <MetricCard label={t('suspendedWorkspaces')} value={data.workspaces.suspended} warn={data.workspaces.suspended > 0} />
        <MetricCard label={t('totalUsers')} value={data.users.total} href="/admin/users" />
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <MetricCard label={t('verifiedUsers')} value={data.users.verified} />
        <MetricCard label={t('unverifiedUsers')} value={data.users.unverified} />
        <MetricCard label={t('lockedUsers')} value={data.users.lockedNow} warn={data.users.lockedNow > 0} />
        <MetricCard label={t('mrrEstimate')} value={`$${(data.mrrEstimate / 100).toFixed(0)}`} />
      </div>

      {/* Tier Breakdown */}
      <Card className="p-4">
        <Typography variant="h4" className="mb-3">{t('tierBreakdown')}</Typography>
        <div className="flex flex-wrap gap-3">
          {tiers.map(([tier, count]) => (
            <div key={tier} className="rounded-lg bg-slate-100 px-3 py-2">
              <Typography variant="label" className="capitalize">{tier}</Typography>
              <Typography variant="h3" className="mt-1">{count}</Typography>
            </div>
          ))}
        </div>
      </Card>

      {/* Pending Issues */}
      <Card className="p-4">
        <Typography variant="h4" className="mb-3">{t('pendingIssues')}</Typography>
        {data.pendingIssues.length === 0 ? (
          <Typography variant="bodySm" className="text-slate-400">{t('noPendingIssues')}</Typography>
        ) : (
          <ul className="space-y-2">
            {data.pendingIssues.map((issue) => (
              <li key={issue.type}>
                <Link href={issue.link} className="flex items-center justify-between rounded bg-amber-50 px-3 py-2 hover:bg-amber-100">
                  <Typography variant="bodySm">{issue.type.replace(/_/g, ' ')}</Typography>
                  <Typography variant="h4" className="text-amber-700">{issue.count}</Typography>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Recent Signups */}
      {data.recentSignups.length > 0 && (
        <Card className="p-4">
          <Typography variant="h4" className="mb-3">{t('recentSignups')}</Typography>
          <div className="flex gap-4 overflow-x-auto">
            {data.recentSignups.map((s) => (
              <div key={s.date} className="shrink-0 text-center">
                <Typography variant="bodyXs" className="text-slate-500">{s.date}</Typography>
                <Typography variant="h3">{s.count}</Typography>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent Activity */}
      <Card className="p-4">
        <Typography variant="h4" className="mb-3">{t('recentActivity')}</Typography>
        {data.recentActivity.length === 0 ? (
          <Typography variant="bodySm" className="text-slate-400">{t('noRecentActivity')}</Typography>
        ) : (
          <ul className="space-y-2">
            {data.recentActivity.slice(0, 10).map((entry) => (
              <li key={entry.auditLogId} className="flex items-center justify-between rounded bg-slate-50 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Typography variant="bodyXs" as="span" className="rounded bg-slate-200 px-2 py-0.5">
                    {entry.eventType}
                  </Typography>
                  <Typography variant="bodySm">{entry.humanDescription ?? ''}</Typography>
                </div>
                <Typography variant="bodyXs" className="text-slate-400">
                  {new Date(entry.timestamp).toLocaleString()}
                </Typography>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

function MetricCard({
  label,
  value,
  href,
  warn,
}: {
  label: string;
  value: string | number;
  href?: string;
  warn?: boolean;
}) {
  const content = (
    <Card className={`p-4 ${warn ? 'border-amber-200 bg-amber-50' : ''}`}>
      <Typography variant="caption" className="text-slate-500">{label}</Typography>
      <Typography variant="h2" className="mt-1">{value}</Typography>
    </Card>
  );

  if (href) {
    return <Link href={href} className="transition-opacity hover:opacity-80">{content}</Link>;
  }
  return content;
}
