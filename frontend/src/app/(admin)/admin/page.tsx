'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useGetOverviewQuery } from '@/store/api/adminApi';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Badge from '@/components/Badge';
import StatCard from '@/components/StatCard';
import { Building2, Users, DollarSign, AlertTriangle } from 'lucide-react';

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
  const { data, isLoading: loading, isError: error, refetch } = useGetOverviewQuery();

  if (loading) {
    return (
      <section className="space-y-6 p-6">
        <div className="h-8 w-48 animate-shimmer rounded-xl bg-slate-200" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-shimmer rounded-xl bg-slate-200" />
          ))}
        </div>
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="p-6">
        <Typography variant="h1" className="mb-4">{t('title')}</Typography>
        <Card className="rounded-xl p-8 text-center">
          <Typography variant="bodyMd" className="text-red-500" role="alert">
            {te('loadFailed')}
          </Typography>
          <Button variant="ghost" size="sm" className="mt-3" onClick={refetch}>
            {te('generic')}
          </Button>
        </Card>
      </section>
    );
  }

  const overview = data as unknown as Overview;
  const tiers = Object.entries(overview.workspaces.byTier);

  return (
    <section className="space-y-6 p-6">
      <Typography variant="h1">{t('title')}</Typography>

      {/* Metric Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Link href="/admin/workspaces" className="transition-all duration-200 hover:opacity-80">
          <StatCard
            title={t('totalWorkspaces')}
            value={overview.workspaces.total}
            icon={<Building2 className="h-6 w-6 text-emerald-600" />}
            colorScheme="emerald"
          />
        </Link>
        <StatCard
          title={t('activeWorkspaces')}
          value={overview.workspaces.active}
          icon={<Building2 className="h-6 w-6 text-emerald-600" />}
          colorScheme="emerald"
        />
        <StatCard
          title={t('suspendedWorkspaces')}
          value={overview.workspaces.suspended}
          icon={<AlertTriangle className="h-6 w-6 text-amber-600" />}
          colorScheme="amber"
        />
        <Link href="/admin/users" className="transition-all duration-200 hover:opacity-80">
          <StatCard
            title={t('totalUsers')}
            value={overview.users.total}
            icon={<Users className="h-6 w-6 text-blue-600" />}
            colorScheme="blue"
          />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard
          title={t('verifiedUsers')}
          value={overview.users.verified}
          icon={<Users className="h-6 w-6 text-blue-600" />}
          colorScheme="blue"
        />
        <StatCard
          title={t('unverifiedUsers')}
          value={overview.users.unverified}
          icon={<Users className="h-6 w-6 text-blue-600" />}
          colorScheme="blue"
        />
        <StatCard
          title={t('lockedUsers')}
          value={overview.users.lockedNow}
          icon={<AlertTriangle className="h-6 w-6 text-amber-600" />}
          colorScheme="amber"
        />
        <StatCard
          title={t('mrrEstimate')}
          value={`$${(overview.mrrEstimate / 100).toFixed(0)}`}
          icon={<DollarSign className="h-6 w-6 text-purple-600" />}
          colorScheme="purple"
        />
      </div>

      {/* Tier Breakdown */}
      <Card className="rounded-xl p-4">
        <Typography variant="h4" className="mb-3">{t('tierBreakdown')}</Typography>
        <div className="flex flex-wrap gap-3">
          {tiers.map(([tier, count]) => (
            <div key={tier} className="rounded-xl bg-slate-100 px-3 py-2">
              <Badge variant="info" size="sm">{tier}</Badge>
              <Typography variant="h3" className="mt-1">{count}</Typography>
            </div>
          ))}
        </div>
      </Card>

      {/* Pending Issues */}
      <Card className="rounded-xl p-4">
        <Typography variant="h4" className="mb-3">{t('pendingIssues')}</Typography>
        {overview.pendingIssues.length === 0 ? (
          <Typography variant="bodySm" className="text-slate-400">{t('noPendingIssues')}</Typography>
        ) : (
          <ul className="space-y-2">
            {overview.pendingIssues.map((issue) => (
              <li key={issue.type}>
                <Link href={issue.link} className="flex items-center justify-between rounded-xl border-2 border-amber-200 bg-amber-50 px-3 py-2 transition-all duration-200 hover:bg-amber-100">
                  <Typography variant="bodySm">{issue.type.replace(/_/g, ' ')}</Typography>
                  <Typography variant="h4" className="text-amber-700">{issue.count}</Typography>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Recent Signups */}
      {overview.recentSignups.length > 0 && (
        <Card className="rounded-xl p-4">
          <Typography variant="h4" className="mb-3">{t('recentSignups')}</Typography>
          <div className="flex gap-4 overflow-x-auto">
            {overview.recentSignups.map((s) => (
              <div key={s.date} className="shrink-0 rounded-xl bg-slate-50 px-3 py-2 text-center">
                <Typography variant="bodyXs" className="text-slate-500">{s.date}</Typography>
                <Typography variant="h3">{s.count}</Typography>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Recent Activity */}
      <Card className="rounded-xl p-4">
        <Typography variant="h4" className="mb-3">{t('recentActivity')}</Typography>
        {overview.recentActivity.length === 0 ? (
          <Typography variant="bodySm" className="text-slate-400">{t('noRecentActivity')}</Typography>
        ) : (
          <ul className="space-y-2">
            {overview.recentActivity.slice(0, 10).map((entry) => (
              <li key={entry.auditLogId} className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <div className="flex items-center gap-2">
                  <Badge variant="default" size="sm">
                    {entry.eventType}
                  </Badge>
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
