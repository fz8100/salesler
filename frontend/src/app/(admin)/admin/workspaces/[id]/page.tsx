'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';
import ReAuthModal from '@/components/ReAuthModal';

interface WorkspaceDetail {
  workspace: {
    workspaceId: string;
    name: string;
    tier: string;
    status: 'active' | 'suspended';
    suspendedAt?: string;
    suspendedBy?: string;
    suspendReason?: string;
    createdAt: string;
  };
  owner: { userId: string; email: string; name: string };
  members: { userId: string; email: string; name: string; role: string; createdAt: string }[];
  recentAudit: { auditLogId: string; eventType: string; humanDescription?: string; timestamp: string }[];
}

type ModalAction = 'suspend' | 'unsuspend' | null;

export default function AdminWorkspaceDetailPage() {
  const t = useTranslations('admin.workspaceDetail');
  const te = useTranslations('admin.errors');
  const params = useParams<{ id: string }>();

  const [data, setData] = useState<WorkspaceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [modalAction, setModalAction] = useState<ModalAction>(null);
  const [reason, setReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await apiClient.get<WorkspaceDetail>(`/admin/workspaces/${params.id}`);
      setData(res);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAction = async (password: string) => {
    if (modalAction === 'suspend') {
      await apiClient.post(`/admin/workspaces/${params.id}/suspend`, { password, reason });
    } else if (modalAction === 'unsuspend') {
      await apiClient.post(`/admin/workspaces/${params.id}/unsuspend`, { password });
    }
    setModalAction(null);
    setReason('');
    loadData();
  };

  if (loading) {
    return (
      <section className="space-y-4 p-6">
        <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
        <div className="h-40 animate-pulse rounded-xl bg-slate-200" />
      </section>
    );
  }

  if (error || !data) {
    return (
      <section className="p-6">
        <Typography variant="bodyMd" className="text-red-500" role="alert">{te('loadFailed')}</Typography>
      </section>
    );
  }

  const ws = data.workspace;
  const isSuspended = ws.status === 'suspended';

  return (
    <section className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Typography variant="h1">{ws.name}</Typography>
          <Typography variant="bodySm" className="text-slate-500">
            {ws.workspaceId} &middot; {data.owner.email}
          </Typography>
        </div>
        <div className="flex gap-2">
          <Typography
            variant="bodyXs"
            as="span"
            className="rounded-full bg-slate-100 px-3 py-1 capitalize"
          >
            {ws.tier}
          </Typography>
          <Typography
            variant="bodyXs"
            as="span"
            className={`rounded-full px-3 py-1 ${
              isSuspended ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
            }`}
          >
            {isSuspended ? t('suspended') : t('active')}
          </Typography>
        </div>
      </div>

      {/* Suspend Info */}
      {isSuspended && ws.suspendedAt && (
        <Card className="border-red-200 bg-red-50 p-4">
          <Typography variant="bodySm" className="text-red-700">
            {t('suspendedAt')}: {new Date(ws.suspendedAt).toLocaleString()}
          </Typography>
          {ws.suspendReason && (
            <Typography variant="bodySm" className="text-red-600">
              {t('suspendReason_label')}: {ws.suspendReason}
            </Typography>
          )}
        </Card>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        {isSuspended ? (
          <Button variant="secondary" size="sm" onClick={() => setModalAction('unsuspend')}>
            {t('unsuspend')}
          </Button>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setModalAction('suspend')}>
            {t('suspend')}
          </Button>
        )}
      </div>

      {/* Suspend reason input */}
      {modalAction === 'suspend' && (
        <div className="max-w-md">
          <Typography variant="label" as="label" className="mb-1 block">
            {t('suspendReason')}
          </Typography>
          <Input
            value={reason}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReason(e.target.value)}
          />
          <Typography variant="bodyXs" className="mt-1 text-slate-400">
            {t('confirmSuspend')}
          </Typography>
        </div>
      )}

      {/* Members */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
          <Typography variant="h4">{t('members')}</Typography>
        </div>
        <table className="w-full text-left text-sm">
          <tbody>
            {data.members.map((m) => (
              <tr key={m.userId} className="border-b border-slate-50">
                <td className="px-4 py-2">
                  <Link href={`/admin/users/${m.userId}`} className="text-accent-600 hover:underline">
                    <Typography variant="bodySm" as="span">{m.name || m.email}</Typography>
                  </Link>
                </td>
                <td className="px-4 py-2">
                  <Typography variant="bodySm" className="text-slate-500">{m.email}</Typography>
                </td>
                <td className="px-4 py-2">
                  <Typography variant="bodyXs" as="span" className="rounded bg-slate-100 px-2 py-0.5 capitalize">
                    {m.role}
                  </Typography>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Recent Audit */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
          <Typography variant="h4">{t('recentAudit')}</Typography>
        </div>
        {data.recentAudit.length === 0 ? (
          <div className="p-4 text-center">
            <Typography variant="bodySm" className="text-slate-400">{t('noAudit')}</Typography>
          </div>
        ) : (
          <ul className="divide-y divide-slate-50">
            {data.recentAudit.slice(0, 20).map((entry) => (
              <li key={entry.auditLogId} className="px-4 py-2">
                <div className="flex items-center justify-between">
                  <Typography variant="bodySm">
                    {entry.humanDescription ?? entry.eventType}
                  </Typography>
                  <Typography variant="bodyXs" className="text-slate-400">
                    {new Date(entry.timestamp).toLocaleString()}
                  </Typography>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* ReAuth Modal */}
      <ReAuthModal
        open={modalAction !== null}
        onClose={() => { setModalAction(null); setReason(''); }}
        onConfirm={handleAction}
        title={modalAction === 'suspend' ? t('suspend') : t('unsuspend')}
        description={modalAction === 'suspend' ? t('confirmSuspend') : t('confirmUnsuspend')}
      />
    </section>
  );
}
