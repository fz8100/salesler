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

interface UserDetail {
  user: {
    userId: string;
    name: string;
    email: string;
    emailVerified: boolean;
    isLocked: boolean;
    isSuperAdmin: boolean;
    createdAt: string;
  };
  workspaces: { workspaceId: string; name: string; role: string }[];
  loginHistory: { auditLogId: string; eventType: string; timestamp: string; humanDescription?: string }[];
  recentAudit: { auditLogId: string; eventType: string; timestamp: string; humanDescription?: string }[];
}

type ModalAction = 'lock' | 'unlock' | 'forceReset' | 'resendVerify' | null;

export default function AdminUserDetailPage() {
  const t = useTranslations('admin.userDetail');
  const te = useTranslations('admin.errors');
  const params = useParams<{ id: string }>();

  const [data, setData] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [modalAction, setModalAction] = useState<ModalAction>(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await apiClient.get<UserDetail>(`/admin/users/${params.id}`);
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
    setActionError('');
    try {
      if (modalAction === 'lock') {
        await apiClient.post(`/admin/users/${params.id}/lock`, { password, reason });
      } else if (modalAction === 'unlock') {
        await apiClient.post(`/admin/users/${params.id}/unlock`, { password });
      } else if (modalAction === 'forceReset') {
        await apiClient.post(`/admin/users/${params.id}/force-password-reset`, { password });
      } else if (modalAction === 'resendVerify') {
        await apiClient.post(`/admin/users/${params.id}/resend-verification`, { password });
      }
      setModalAction(null);
      setReason('');
      loadData();
    } catch {
      throw new Error('Action failed');
    }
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

  const user = data.user;

  const modalDescriptions: Record<string, string> = {
    lock: t('confirmLock'),
    unlock: t('confirmUnlock'),
    forceReset: t('confirmReset'),
    resendVerify: t('confirmResend'),
  };

  const modalTitles: Record<string, string> = {
    lock: t('lock'),
    unlock: t('unlock'),
    forceReset: t('forceReset'),
    resendVerify: t('resendVerify'),
  };

  return (
    <section className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Typography variant="h1">{user.name}</Typography>
          <Typography variant="bodySm" className="text-slate-500">
            {user.email} &middot; {user.userId}
          </Typography>
        </div>
        <div className="flex gap-2">
          {user.isLocked && (
            <Typography variant="bodyXs" as="span" className="rounded-full bg-red-100 px-3 py-1 text-red-700">
              {t('locked')}
            </Typography>
          )}
          {user.isSuperAdmin && (
            <Typography variant="bodyXs" as="span" className="rounded-full bg-purple-100 px-3 py-1 text-purple-700">
              {t('superadmin')}
            </Typography>
          )}
          <Typography
            variant="bodyXs"
            as="span"
            className={`rounded-full px-3 py-1 ${user.emailVerified ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}
          >
            {user.emailVerified ? t('verified') : t('unverified')}
          </Typography>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {user.isLocked ? (
          <Button variant="secondary" size="sm" onClick={() => setModalAction('unlock')}>
            {t('unlock')}
          </Button>
        ) : (
          <Button variant="secondary" size="sm" onClick={() => setModalAction('lock')}>
            {t('lock')}
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={() => setModalAction('forceReset')}>
          {t('forceReset')}
        </Button>
        {!user.emailVerified && (
          <Button variant="secondary" size="sm" onClick={() => setModalAction('resendVerify')}>
            {t('resendVerify')}
          </Button>
        )}
      </div>

      {/* Lock reason input */}
      {modalAction === 'lock' && (
        <div className="max-w-md">
          <Typography variant="label" as="label" className="mb-1 block">{t('lockReason')}</Typography>
          <Input
            value={reason}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReason(e.target.value)}
          />
        </div>
      )}

      {actionError && (
        <div role="alert" className="rounded border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">{actionError}</Typography>
        </div>
      )}

      {/* Workspaces */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
          <Typography variant="h4">{t('workspaces')}</Typography>
        </div>
        {data.workspaces.length === 0 ? (
          <div className="p-4 text-center">
            <Typography variant="bodySm" className="text-slate-400">{t('noWorkspaces')}</Typography>
          </div>
        ) : (
          <ul className="divide-y divide-slate-50">
            {data.workspaces.map((ws) => (
              <li key={ws.workspaceId} className="flex items-center justify-between px-4 py-2">
                <Link href={`/admin/workspaces/${ws.workspaceId}`} className="text-accent-600 hover:underline">
                  <Typography variant="bodySm" as="span">{ws.name || ws.workspaceId}</Typography>
                </Link>
                <Typography variant="bodyXs" as="span" className="rounded bg-slate-100 px-2 py-0.5 capitalize">
                  {ws.role}
                </Typography>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Login History */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-100 bg-slate-50 px-4 py-3">
          <Typography variant="h4">{t('loginHistory')}</Typography>
        </div>
        {data.loginHistory.length === 0 ? (
          <div className="p-4 text-center">
            <Typography variant="bodySm" className="text-slate-400">{t('noLoginHistory')}</Typography>
          </div>
        ) : (
          <ul className="divide-y divide-slate-50">
            {data.loginHistory.slice(0, 20).map((entry) => (
              <li key={entry.auditLogId} className="flex items-center justify-between px-4 py-2">
                <Typography variant="bodySm">{entry.humanDescription ?? entry.eventType}</Typography>
                <Typography variant="bodyXs" className="text-slate-400">
                  {new Date(entry.timestamp).toLocaleString()}
                </Typography>
              </li>
            ))}
          </ul>
        )}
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
              <li key={entry.auditLogId} className="flex items-center justify-between px-4 py-2">
                <Typography variant="bodySm">{entry.humanDescription ?? entry.eventType}</Typography>
                <Typography variant="bodyXs" className="text-slate-400">
                  {new Date(entry.timestamp).toLocaleString()}
                </Typography>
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
        title={modalAction ? modalTitles[modalAction] : undefined}
        description={modalAction ? modalDescriptions[modalAction] : undefined}
      />
    </section>
  );
}
