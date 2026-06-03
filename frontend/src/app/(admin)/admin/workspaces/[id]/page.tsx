'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import {
  useGetAdminWorkspaceQuery,
  useSuspendWorkspaceMutation,
  useUnsuspendWorkspaceMutation,
} from '@/store/api/adminApi';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import ReAuthModal from '@/components/ReAuthModal';


type ModalAction = 'suspend' | 'unsuspend' | null;

export default function AdminWorkspaceDetailPage() {
  const t = useTranslations('admin.workspaceDetail');
  const te = useTranslations('admin.errors');
  const params = useParams<{ id: string }>();

  const { data, isLoading: loading, isError: error } = useGetAdminWorkspaceQuery(params.id);

  const [suspendWorkspace] = useSuspendWorkspaceMutation();
  const [unsuspendWorkspace] = useUnsuspendWorkspaceMutation();

  const [modalAction, setModalAction] = useState<ModalAction>(null);
  const [reason, setReason] = useState('');

  const handleAction = async (password: string) => {
    if (modalAction === 'suspend') {
      await suspendWorkspace({ id: params.id, password, reason }).unwrap();
    } else if (modalAction === 'unsuspend') {
      await unsuspendWorkspace({ id: params.id, password }).unwrap();
    }
    setModalAction(null);
    setReason('');
  };

  if (loading) {
    return (
      <section className="space-y-4 p-6">
        <div className="h-8 w-64 animate-shimmer rounded-xl bg-slate-200" />
        <div className="h-40 animate-shimmer rounded-xl bg-slate-200" />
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

  const detail = data as unknown as {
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
  };

  const ws = detail.workspace;
  const isSuspended = ws.status === 'suspended';

  return (
    <section className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Typography variant="h1">{ws.name}</Typography>
          <Typography variant="bodySm" className="text-slate-500">
            {ws.workspaceId} &middot; {detail.owner.email}
          </Typography>
        </div>
        <div className="flex gap-2">
          <Badge variant="info">{ws.tier}</Badge>
          {isSuspended ? (
            <Badge variant="danger">{t('suspended')}</Badge>
          ) : (
            <Badge variant="success">{t('active')}</Badge>
          )}
        </div>
      </div>

      {/* Suspend Info */}
      {isSuspended && ws.suspendedAt && (
        <Card className="border-2 border-red-200 rounded-xl bg-red-50 p-4">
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
          <Input
            label={t('suspendReason')}
            value={reason}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReason(e.target.value)}
          />
          <Typography variant="bodyXs" className="mt-1 text-slate-400">
            {t('confirmSuspend')}
          </Typography>
        </div>
      )}

      {/* Members */}
      <Card className="overflow-hidden rounded-xl">
        <div className="rounded-t-xl border-b border-slate-100 bg-slate-50 px-4 py-3">
          <Typography variant="h4">{t('members')}</Typography>
        </div>
        <table className="w-full text-left text-sm">
          <tbody>
            {detail.members.map((m) => (
              <tr key={m.userId} className="border-b border-slate-50 transition-all duration-200 hover:bg-slate-50">
                <td className="px-4 py-2">
                  <Link href={`/admin/users/${m.userId}`} className="text-accent-600 hover:underline">
                    <Typography variant="bodySm" as="span">{m.name || m.email}</Typography>
                  </Link>
                </td>
                <td className="px-4 py-2">
                  <Typography variant="bodySm" className="text-slate-500">{m.email}</Typography>
                </td>
                <td className="px-4 py-2">
                  <Badge variant="default" size="sm">{m.role}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {/* Recent Audit */}
      <Card className="overflow-hidden rounded-xl">
        <div className="rounded-t-xl border-b border-slate-100 bg-slate-50 px-4 py-3">
          <Typography variant="h4">{t('recentAudit')}</Typography>
        </div>
        {detail.recentAudit.length === 0 ? (
          <div className="p-4 text-center">
            <Typography variant="bodySm" className="text-slate-400">{t('noAudit')}</Typography>
          </div>
        ) : (
          <ul className="divide-y divide-slate-50">
            {detail.recentAudit.slice(0, 20).map((entry) => (
              <li key={entry.auditLogId} className="px-4 py-2 transition-all duration-200 hover:bg-slate-50">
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
