'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import {
  useGetUserQuery,
  useLockUserMutation,
  useUnlockUserMutation,
  useForcePasswordResetMutation,
  useResendVerificationMutation,
} from '@/store/api/adminApi';
import Typography from '@/components/Typography';
import Card from '@/components/Card';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import ReAuthModal from '@/components/ReAuthModal';
import { Lock, Unlock, KeyRound, Mail } from 'lucide-react';

type ModalAction = 'lock' | 'unlock' | 'forceReset' | 'resendVerify' | null;

export default function AdminUserDetailPage() {
  const t = useTranslations('admin.userDetail');
  const te = useTranslations('admin.errors');
  const params = useParams<{ id: string }>();

  const { data, isLoading: loading, isError: error } = useGetUserQuery(params.id);

  const [lockUser] = useLockUserMutation();
  const [unlockUser] = useUnlockUserMutation();
  const [forcePasswordReset] = useForcePasswordResetMutation();
  const [resendVerification] = useResendVerificationMutation();

  const [modalAction, setModalAction] = useState<ModalAction>(null);
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState('');

  const handleAction = async (password: string) => {
    setActionError('');
    try {
      if (modalAction === 'lock') {
        await lockUser({ id: params.id, password, reason }).unwrap();
      } else if (modalAction === 'unlock') {
        await unlockUser({ id: params.id, password }).unwrap();
      } else if (modalAction === 'forceReset') {
        await forcePasswordReset({ id: params.id, password }).unwrap();
      } else if (modalAction === 'resendVerify') {
        await resendVerification({ id: params.id, password }).unwrap();
      }
      setModalAction(null);
      setReason('');
    } catch {
      throw new Error('Action failed');
    }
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
  };

  const user = detail.user;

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
            <Badge variant="danger">{t('locked')}</Badge>
          )}
          {user.isSuperAdmin && (
            <Badge variant="primary">{t('superadmin')}</Badge>
          )}
          <Badge variant={user.emailVerified ? 'success' : 'warning'}>
            {user.emailVerified ? t('verified') : t('unverified')}
          </Badge>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {user.isLocked ? (
          <Button variant="secondary" size="sm" iconLeft={<Unlock className="h-4 w-4" />} onClick={() => setModalAction('unlock')}>
            {t('unlock')}
          </Button>
        ) : (
          <Button variant="secondary" size="sm" iconLeft={<Lock className="h-4 w-4" />} onClick={() => setModalAction('lock')}>
            {t('lock')}
          </Button>
        )}
        <Button variant="secondary" size="sm" iconLeft={<KeyRound className="h-4 w-4" />} onClick={() => setModalAction('forceReset')}>
          {t('forceReset')}
        </Button>
        {!user.emailVerified && (
          <Button variant="secondary" size="sm" iconLeft={<Mail className="h-4 w-4" />} onClick={() => setModalAction('resendVerify')}>
            {t('resendVerify')}
          </Button>
        )}
      </div>

      {/* Lock reason input */}
      {modalAction === 'lock' && (
        <div className="max-w-md">
          <Input
            label={t('lockReason')}
            value={reason}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setReason(e.target.value)}
          />
        </div>
      )}

      {actionError && (
        <div role="alert" className="rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">{actionError}</Typography>
        </div>
      )}

      {/* Workspaces */}
      <Card className="overflow-hidden rounded-xl">
        <div className="rounded-t-xl border-b border-slate-100 bg-slate-50 px-4 py-3">
          <Typography variant="h4">{t('workspaces')}</Typography>
        </div>
        {detail.workspaces.length === 0 ? (
          <div className="p-4 text-center">
            <Typography variant="bodySm" className="text-slate-400">{t('noWorkspaces')}</Typography>
          </div>
        ) : (
          <ul className="divide-y divide-slate-50">
            {detail.workspaces.map((ws) => (
              <li key={ws.workspaceId} className="flex items-center justify-between px-4 py-2 transition-all duration-200 hover:bg-slate-50">
                <Link href={`/admin/workspaces/${ws.workspaceId}`} className="text-accent-600 hover:underline">
                  <Typography variant="bodySm" as="span">{ws.name || ws.workspaceId}</Typography>
                </Link>
                <Badge variant="default" size="sm">{ws.role}</Badge>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Login History */}
      <Card className="overflow-hidden rounded-xl">
        <div className="rounded-t-xl border-b border-slate-100 bg-slate-50 px-4 py-3">
          <Typography variant="h4">{t('loginHistory')}</Typography>
        </div>
        {detail.loginHistory.length === 0 ? (
          <div className="p-4 text-center">
            <Typography variant="bodySm" className="text-slate-400">{t('noLoginHistory')}</Typography>
          </div>
        ) : (
          <ul className="divide-y divide-slate-50">
            {detail.loginHistory.slice(0, 20).map((entry) => (
              <li key={entry.auditLogId} className="flex items-center justify-between px-4 py-2 transition-all duration-200 hover:bg-slate-50">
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
              <li key={entry.auditLogId} className="flex items-center justify-between px-4 py-2 transition-all duration-200 hover:bg-slate-50">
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
