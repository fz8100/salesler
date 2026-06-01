'use client';

import Typography from '@/components/Typography';
import Button from '@/components/Button';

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
      <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
        <table className="w-full text-left text-sm" aria-label={tableLabel}>
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr>
              <th className="px-4 py-3">
                <Typography variant="label" className="text-slate-600">{columns.timestamp}</Typography>
              </th>
              <th className="px-4 py-3">
                <Typography variant="label" className="text-slate-600">{columns.user}</Typography>
              </th>
              <th className="px-4 py-3">
                <Typography variant="label" className="text-slate-600">{columns.action}</Typography>
              </th>
              <th className="px-4 py-3">
                <Typography variant="label" className="text-slate-600">{columns.ip}</Typography>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log) => (
              <tr key={log.auditLogId} className="hover:bg-slate-50">
                <td className="whitespace-nowrap px-4 py-3">
                  <Typography variant="bodySm" className="text-slate-500">{formatTimestamp(log.timestamp)}</Typography>
                </td>
                <td className="px-4 py-3">
                  <Typography variant="bodySm" className="font-medium">
                    {log.userName ?? log.userEmail ?? log.userId}
                  </Typography>
                </td>
                <td className="px-4 py-3">
                  <Typography variant="bodySm">{log.humanDescription ?? log.eventType}</Typography>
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

      {/* Mobile card list (visible on mobile only) */}
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 md:hidden" aria-label={tableLabel}>
        {logs.map((log) => (
          <li key={log.auditLogId} className="px-4 py-3">
            <div className="flex items-start justify-between gap-2">
              <Typography variant="bodySm" className="font-medium">
                {log.userName ?? log.userEmail ?? log.userId}
              </Typography>
              <Typography variant="caption" className="shrink-0 text-slate-400">
                {formatTimestamp(log.timestamp)}
              </Typography>
            </div>
            <Typography variant="bodySm" className="mt-0.5 text-slate-600">
              {log.humanDescription ?? log.eventType}
            </Typography>
          </li>
        ))}
      </ul>

      {cursor && (
        <div className="mt-4 text-center">
          <Button variant="ghost" size="sm" onClick={onLoadMore} loading={loadingMore}>
            {loadMoreLabel}
          </Button>
        </div>
      )}
    </>
  );
}
