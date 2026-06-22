'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Download, Shield } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import {
  useListAuditLogQuery,
  useLazyListAuditLogQuery,
  useListMembersQuery,
  useExportAuditLogMutation,
} from '@/store/api/settingsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import EmptyState from '@/components/EmptyState';
import UpgradeModal from '@/components/UpgradeModal';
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
  const user = useAppSelector((s) => s.auth.user);
  const tier = user?.tier ?? 'free';
  const role = user?.role ?? 'member';
  const workspaceId = user?.workspaceId ?? '';

  const [filterUserId, setFilterUserId] = useState('');
  const [filterEventType, setFilterEventType] = useState('');
  const [filterEntityType, setFilterEntityType] = useState('');
  const [extraLogs, setExtraLogs] = useState<AuditLogEntry[]>([]);
  const [loadMoreCursor, setLoadMoreCursor] = useState<string | undefined>();
  const [exportAuditLog, { isLoading: exporting }] = useExportAuditLogMutation();
  const [exportError, setExportError] = useState(false);

  const isTeamTier = tier === 'team';
  const isOwner = role === 'owner';

  const { data, isLoading: loading, isError } = useListAuditLogQuery(
    {
      userId: filterUserId || undefined,
      eventType: filterEventType || undefined,
      entityType: filterEntityType || undefined,
      limit: PAGE_SIZE,
    },
    { skip: !isTeamTier || !isOwner },
  );

  const [triggerLoadMore, { isFetching: loadingMore }] = useLazyListAuditLogQuery();

  const { data: membersData } = useListMembersQuery(workspaceId, {
    skip: !isTeamTier || !isOwner || !workspaceId,
  });

  // Map RTK audit log entries to local shape
  const baseLogs: AuditLogEntry[] = (data?.items ?? []).map((item) => ({
    auditLogId: item.logId,
    userId: item.userId ?? '',
    userName: item.userName,
    userEmail: undefined,
    eventType: item.eventType,
    entityType: item.entityType,
    entityId: item.entityId,
    ipAddress: item.ipAddress,
    humanDescription: undefined,
    timestamp: item.createdAt,
  }));

  const logs: AuditLogEntry[] = [...baseLogs, ...extraLogs];
  const cursor = loadMoreCursor ?? data?.cursor;

  const members: TeamMember[] = (membersData?.members ?? []).map((m) => ({
    userId: m.userId,
    name: m.name,
    email: m.email,
  }));

  const loadMore = async () => {
    if (!cursor) return;
    const result = await triggerLoadMore({
      userId: filterUserId || undefined,
      eventType: filterEventType || undefined,
      entityType: filterEntityType || undefined,
      cursor,
      limit: PAGE_SIZE,
    });
    if (result.data) {
      const newLogs: AuditLogEntry[] = result.data.items.map((item) => ({
        auditLogId: item.logId,
        userId: item.userId ?? '',
        userName: item.userName,
        userEmail: undefined,
        eventType: item.eventType,
        entityType: item.entityType,
        entityId: item.entityId,
        ipAddress: item.ipAddress,
        humanDescription: undefined,
        timestamp: item.createdAt,
      }));
      setExtraLogs((prev) => [...prev, ...newLogs]);
      setLoadMoreCursor(result.data.cursor);
    }
  };

  const handleFilterChange = <K extends 'userId' | 'eventType' | 'entityType'>(
    key: K,
    value: string,
  ) => {
    // Reset extra logs and cursor when filters change
    setExtraLogs([]);
    setLoadMoreCursor(undefined);
    if (key === 'userId') setFilterUserId(value);
    if (key === 'eventType') setFilterEventType(value);
    if (key === 'entityType') setFilterEntityType(value);
  };

  const handleExport = async () => {
    setExportError(false);
    try {
      const url = await exportAuditLog({
        userId: filterUserId || undefined,
        eventType: filterEventType || undefined,
        entityType: filterEntityType || undefined,
      }).unwrap();
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError(true);
    }
  };

  const [showUpgrade, setShowUpgrade] = useState(false);

  if (!isTeamTier) {
    return (
      <section>
        <Typography variant="h2" className="mb-2">{t('upgradeTitle')}</Typography>
        <EmptyState
          icon={<Shield className="h-8 w-8" />}
          title={t('upgradeDescription')}
          action={{ label: t('upgradeCta'), onClick: () => setShowUpgrade(true) }}
        />
        <UpgradeModal
          open={showUpgrade}
          onClose={() => setShowUpgrade(false)}
          feature="audit_log"
          currentTier={tier as 'free' | 'solo' | 'team'}
        />
      </section>
    );
  }

  if (!isOwner) {
    return (
      <section>
        <Typography variant="h2" className="mb-2">{t('title')}</Typography>
        <Card className="rounded-xl p-8 text-center">
          <Typography variant="bodyMd" className="text-neutral-500">{t('ownerOnly')}</Typography>
        </Card>
      </section>
    );
  }

  const error = isError || exportError;

  return (
    <section>
      <div className="mb-6 flex items-center justify-between">
        <Typography variant="h2">{t('title')}</Typography>
        <Button variant="secondary" size="sm" className="active:scale-95" onClick={handleExport} loading={exporting}>
          <Download className="mr-1.5 h-4 w-4" />
          {exporting ? t('exporting') : t('export')}
        </Button>
      </div>

      <Typography variant="bodySm" className="mb-4 text-neutral-500">{t('description')}</Typography>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3">
        <div>
          <Typography as="label" variant="label" htmlFor="filter-user" className="mb-1 block">
            {t('filters.userLabel')}
          </Typography>
          <select
            id="filter-user"
            value={filterUserId}
            onChange={(e) => handleFilterChange('userId', e.target.value)}
            className="h-12 min-h-[48px] rounded-lg border-2 border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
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
            onChange={(e) => handleFilterChange('eventType', e.target.value)}
            className="h-12 min-h-[48px] rounded-lg border-2 border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
          >
            <option value="">{t('filters.eventTypeAll')}</option>
            {EVENT_TYPE_OPTIONS.map((et) => (
              <option key={et} value={et}>{t(`eventTypes.${et.replace(/\./g, '_')}` as never)}</option>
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
            onChange={(e) => handleFilterChange('entityType', e.target.value)}
            className="h-12 min-h-[48px] rounded-lg border-2 border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-700 transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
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
          <div className="h-10 animate-shimmer rounded-xl bg-neutral-100" />
          <div className="h-10 animate-shimmer rounded-xl bg-neutral-100" />
          <div className="h-10 animate-shimmer rounded-xl bg-neutral-100" />
        </div>
      ) : error ? (
        <Card className="rounded-xl p-8 text-center">
          <Typography variant="bodyMd" className="text-red-500" role="alert">
            {t('errors.generic')}
          </Typography>
        </Card>
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<Shield className="h-8 w-8" />}
          title={
            filterEventType || filterEntityType || filterUserId
              ? t('emptyFiltered')
              : t('empty')
          }
        />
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
