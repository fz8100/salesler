'use client';

import { useState, useEffect, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser, getAccessToken } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import AuditLogTable from './AuditLogTable';

interface AuditLogEntry {
  auditLogId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  eventType: string;
  entityType?: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  humanDescription?: string;
  timestamp: string;
}

interface AuditListResponse {
  items: AuditLogEntry[];
  cursor?: string;
}

interface TeamMember {
  userId: string;
  name: string;
  email: string;
}

const PAGE_SIZE = 50;

const EVENT_TYPE_OPTIONS = [
  'auth.login', 'auth.logout', 'auth.password_changed', 'auth.password_reset_completed',
  'deal.created', 'deal.updated', 'deal.stage_changed', 'deal.deleted',
  'contact.created', 'contact.updated', 'contact.deleted',
  'proposal.created', 'proposal.sent', 'proposal.deleted',
  'member.invited', 'member.joined', 'member.removed', 'member.role_changed',
  'member.invite_cancelled',
  'workspace.created', 'workspace.deleted', 'workspace.settings_updated',
  'integration.connected', 'integration.disconnected',
  'billing.tier_changed', 'billing.cancelled',
] as const;

const ENTITY_TYPE_OPTIONS = [
  'deal', 'contact', 'proposal', 'member', 'invite', 'workspace', 'integration',
] as const;

export default function AuditLogPage() {
  const t = useTranslations('settings.auditLog');
  const user = getUser();
  const tier = user?.tier ?? 'free';
  const role = user?.role ?? 'member';

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState(false);
  const [filterUserId, setFilterUserId] = useState('');
  const [filterEventType, setFilterEventType] = useState('');
  const [filterEntityType, setFilterEntityType] = useState('');
  const [members, setMembers] = useState<TeamMember[]>([]);

  const isTeamTier = tier === 'team';
  const isOwner = role === 'owner';

  const buildQuery = useCallback(
    (extra: Record<string, string> = {}) => {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), ...extra });
      if (filterUserId) params.set('userId', filterUserId);
      if (filterEventType) params.set('eventType', filterEventType);
      if (filterEntityType) params.set('entityType', filterEntityType);
      return params.toString();
    },
    [filterUserId, filterEventType, filterEntityType],
  );

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await apiClient.get<AuditListResponse>(`/audit-logs?${buildQuery()}`);
      setLogs(res.items);
      setCursor(res.cursor);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const res = await apiClient.get<AuditListResponse>(
        `/audit-logs?${buildQuery({ cursor })}`,
      );
      setLogs((prev) => [...prev, ...res.items]);
      setCursor(res.cursor);
    } catch {
      setError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (filterUserId) params.set('userId', filterUserId);
      if (filterEventType) params.set('eventType', filterEventType);
      if (filterEntityType) params.set('entityType', filterEntityType);
      const apiUrl = process.env.NEXT_PUBLIC_API_URL;
      const token = getAccessToken();
      const res = await fetch(`${apiUrl}/audit-logs/export?${params.toString()}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        credentials: 'include',
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError(true);
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (isTeamTier && isOwner) {
      loadLogs();
      apiClient
        .get<{ members: TeamMember[] }>('/workspaces/members')
        .then((res) => setMembers(res.members))
        .catch(() => { /* non-critical */ });
    } else {
      setLoading(false);
    }
  }, [isTeamTier, isOwner, loadLogs]);

  if (!isTeamTier) {
    return (
      <section>
        <Typography variant="h2" className="mb-2">{t('upgradeTitle')}</Typography>
        <Card className="p-8 text-center">
          <Typography variant="bodyMd" className="text-slate-500">
            {t('upgradeDescription')}
          </Typography>
          <Button className="mt-4" onClick={() => { window.location.href = '/settings/billing'; }}>
            {t('upgradeCta')}
          </Button>
        </Card>
      </section>
    );
  }

  if (!isOwner) {
    return (
      <section>
        <Typography variant="h2" className="mb-2">{t('title')}</Typography>
        <Card className="p-8 text-center">
          <Typography variant="bodyMd" className="text-slate-500">{t('ownerOnly')}</Typography>
        </Card>
      </section>
    );
  }

  return (
    <section>
      <div className="mb-6 flex items-center justify-between">
        <Typography variant="h2">{t('title')}</Typography>
        <Button variant="secondary" size="sm" onClick={handleExport} loading={exporting}>
          {exporting ? t('exporting') : t('export')}
        </Button>
      </div>

      <Typography variant="bodySm" className="mb-4 text-slate-500">{t('description')}</Typography>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3">
        <div>
          <Typography as="label" variant="label" htmlFor="filter-user" className="mb-1 block">
            {t('filters.userLabel')}
          </Typography>
          <select
            id="filter-user"
            value={filterUserId}
            onChange={(e) => setFilterUserId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="">{t('filters.userAll')}</option>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>{m.name || m.email}</option>
            ))}
          </select>
        </div>
        <div>
          <Typography as="label" variant="label" htmlFor="filter-event-type" className="mb-1 block">
            {t('filters.eventTypeLabel')}
          </Typography>
          <select
            id="filter-event-type"
            value={filterEventType}
            onChange={(e) => setFilterEventType(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="">{t('filters.eventTypeAll')}</option>
            {EVENT_TYPE_OPTIONS.map((et) => (
              <option key={et} value={et}>{t(`eventTypes.${et}` as never)}</option>
            ))}
          </select>
        </div>
        <div>
          <Typography as="label" variant="label" htmlFor="filter-entity-type" className="mb-1 block">
            {t('filters.entityTypeLabel')}
          </Typography>
          <select
            id="filter-entity-type"
            value={filterEntityType}
            onChange={(e) => setFilterEntityType(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-700"
          >
            <option value="">{t('filters.entityTypeAll')}</option>
            {ENTITY_TYPE_OPTIONS.map((et) => (
              <option key={et} value={et}>{t(`entityTypes.${et}` as never)}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          <div className="h-10 animate-pulse rounded bg-slate-100" />
          <div className="h-10 animate-pulse rounded bg-slate-100" />
          <div className="h-10 animate-pulse rounded bg-slate-100" />
        </div>
      ) : error ? (
        <Card className="p-8 text-center">
          <Typography variant="bodyMd" className="text-red-500" role="alert">
            {t('errors.generic')}
          </Typography>
          <Button variant="ghost" size="sm" className="mt-3" onClick={loadLogs}>
            {t('retry')}
          </Button>
        </Card>
      ) : logs.length === 0 ? (
        <Card className="p-8 text-center">
          <Typography variant="bodyMd" className="text-slate-400">
            {filterEventType || filterEntityType || filterUserId
              ? t('emptyFiltered')
              : t('empty')}
          </Typography>
        </Card>
      ) : (
        <AuditLogTable
          logs={logs}
          cursor={cursor}
          loadingMore={loadingMore}
          onLoadMore={loadMore}
          columns={{
            timestamp: t('columns.timestamp'),
            user: t('columns.user'),
            action: t('columns.action'),
            ip: t('columns.ip'),
          }}
          loadMoreLabel={t('loadMore')}
          tableLabel={t('tableLabel')}
        />
      )}
    </section>
  );
}
