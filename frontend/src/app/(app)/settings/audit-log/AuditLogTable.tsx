'use client';

import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Badge from '@/components/Badge';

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

interface AuditLogTableProps {
  logs: AuditLogEntry[];
  cursor?: string;
  loadingMore: boolean;
  onLoadMore: () => void;
  columns: { timestamp: string; user: string; action: string; ip: string };
  loadMoreLabel: string;
  tableLabel: string;
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function parseUserAgent(ua?: string): string {
  if (!ua) return '';
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Safari')) return 'Safari';
  if (ua.includes('Edge')) return 'Edge';
  return ua.slice(0, 30);
}

function getEventBadgeVariant(eventType: string): 'default' | 'success' | 'warning' | 'danger' | 'info' | 'primary' {
  if (eventType.startsWith('auth.')) return 'info';
  if (eventType.includes('created') || eventType.includes('joined') || eventType.includes('connected')) return 'success';
  if (eventType.includes('deleted') || eventType.includes('removed') || eventType.includes('disconnected') || eventType.includes('cancelled')) return 'danger';
  if (eventType.includes('updated') || eventType.includes('changed')) return 'warning';
  return 'default';
}

export default function AuditLogTable({
  logs,
  cursor,
  loadingMore,
  onLoadMore,
  columns,
  loadMoreLabel,
  tableLabel,
}: AuditLogTableProps) {
  return (
    <>
      {/* Desktop table (hidden on mobile) */}
      <Card className="hidden overflow-hidden rounded-xl md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm" aria-label={tableLabel}>
            <thead className="border-b border-neutral-200 bg-neutral-50">
              <tr>
                <th className="px-4 py-3">
                  <Typography variant="label" className="text-neutral-600">{columns.timestamp}</Typography>
                </th>
                <th className="px-4 py-3">
                  <Typography variant="label" className="text-neutral-600">{columns.user}</Typography>
                </th>
                <th className="px-4 py-3">
                  <Typography variant="label" className="text-neutral-600">{columns.action}</Typography>
                </th>
                <th className="px-4 py-3">
                  <Typography variant="label" className="text-neutral-600">{columns.ip}</Typography>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {logs.map((log) => (
                <tr key={log.auditLogId} className="transition-all duration-200 hover:bg-neutral-50">
                  <td className="whitespace-nowrap px-4 py-3">
                    <Typography variant="bodySm" className="text-neutral-500">{formatTimestamp(log.timestamp)}</Typography>
                  </td>
                  <td className="px-4 py-3">
                    <Typography variant="bodySm" className="font-medium">
                      {log.userName ?? log.userEmail ?? log.userId}
                    </Typography>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Badge variant={getEventBadgeVariant(log.eventType)} size="sm">
                        {log.eventType}
                      </Badge>
                      {log.humanDescription && log.humanDescription !== log.eventType && (
                        <Typography variant="bodySm" className="text-neutral-500">{log.humanDescription}</Typography>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Typography variant="caption">
                      {[log.ipAddress, parseUserAgent(log.userAgent)].filter(Boolean).join(' / ')}
                    </Typography>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mobile card list (visible on mobile only) */}
      <Card className="rounded-xl md:hidden">
        <ul className="divide-y divide-neutral-100" aria-label={tableLabel}>
          {logs.map((log) => (
            <li key={log.auditLogId} className="px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <Typography variant="bodySm" className="font-medium">
                  {log.userName ?? log.userEmail ?? log.userId}
                </Typography>
                <Typography variant="caption" className="shrink-0 text-neutral-400">
                  {formatTimestamp(log.timestamp)}
                </Typography>
              </div>
              <div className="mt-1">
                <Badge variant={getEventBadgeVariant(log.eventType)} size="sm">
                  {log.eventType}
                </Badge>
              </div>
              {log.humanDescription && log.humanDescription !== log.eventType && (
                <Typography variant="bodySm" className="mt-0.5 text-neutral-600">
                  {log.humanDescription}
                </Typography>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {cursor && (
        <div className="mt-4 text-center">
          <Button variant="ghost" size="sm" className="active:scale-95" onClick={onLoadMore} loading={loadingMore}>
            {loadMoreLabel}
          </Button>
        </div>
      )}
    </>
  );
}
