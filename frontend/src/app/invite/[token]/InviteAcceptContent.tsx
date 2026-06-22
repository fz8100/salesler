'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AlertCircle, CheckCircle } from 'lucide-react';
import { useGetInviteQuery, useAcceptInviteMutation, useSwitchWorkspaceMutation } from '@/store/api/workspacesApi';
import { useAppSelector, useAppDispatch } from '@/store/hooks';
import { setCredentials } from '@/store/slices/authSlice';
import type { User } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Badge from '@/components/Badge';

export default function InviteAcceptContent() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const t = useTranslations('invite');
  const user = useAppSelector((s) => s.auth.user);

  const dispatch = useAppDispatch();
  const { data: invite, isLoading, isError, error: queryError } = useGetInviteQuery(token);
  const [acceptInvite] = useAcceptInviteMutation();
  const [switchWorkspace] = useSwitchWorkspaceMutation();

  const [status, setStatus] = useState<'idle' | 'accepting' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [successWorkspaceName, setSuccessWorkspaceName] = useState('');

  // Derive error message from query error
  const inviteError = (() => {
    if (!isError) return '';
    const err = queryError as { message?: string };
    if (err?.message?.includes('expired')) return t('expired');
    if (err?.message?.includes('cancelled')) return t('cancelled');
    if (err?.message?.includes('accepted')) return t('accepted');
    return t('notFound');
  })();

  const handleAccept = async () => {
    if (!user) {
      // Not logged in — redirect to login with return URL
      router.push(`/login?returnTo=/invite/${token}`);
      return;
    }

    setStatus('accepting');
    try {
      const result = await acceptInvite(token).unwrap() as unknown as {
        workspaceId: string;
        workspaceName: string;
        role: string;
      };

      setSuccessWorkspaceName(result.workspaceName);

      // Auto-switch to the invited workspace
      try {
        const switchResult = await switchWorkspace({ workspaceId: result.workspaceId }).unwrap() as {
          accessToken: string;
          expiresIn: number;
          user: User;
        };
        dispatch(setCredentials({
          accessToken: switchResult.accessToken,
          expiresIn: switchResult.expiresIn,
          user: switchResult.user,
        }));
      } catch {
        // Switch failed — still mark as success, user can switch manually
      }

      setStatus('success');
      setTimeout(() => {
        router.push('/dashboard');
      }, 2000);
    } catch (err) {
      const error = err as { message?: string };
      setStatus('error');
      setErrorMessage(error.message ?? t('errors.generic'));
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-8">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="animate-fade-in-up space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
          <AlertCircle className="h-6 w-6 text-red-600" />
        </div>
        <Typography variant="bodyMd">{inviteError}</Typography>
        <Button variant="secondary" onClick={() => router.push('/login')}>
          {t('goToSignIn')}
        </Button>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="animate-fade-in-up space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
          <AlertCircle className="h-6 w-6 text-red-600" />
        </div>
        <Typography variant="bodyMd">{errorMessage}</Typography>
        <Button variant="secondary" onClick={() => router.push('/login')}>
          {t('goToSignIn')}
        </Button>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="animate-fade-in-up space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary-100">
          <CheckCircle className="h-6 w-6 text-primary-600" />
        </div>
        <Typography variant="h4">
          {t('success', { workspace: invite?.workspaceName ?? successWorkspaceName })}
        </Typography>
        <Typography variant="bodySm" className="text-neutral-500">
          {t('redirecting')}
        </Typography>
      </div>
    );
  }

  // Ready state — show invite details
  return (
    <div className="space-y-6 text-center">
      <div>
        <Typography variant="bodyMd">
          {t('invitedBy', { name: invite?.inviterName ?? '' })}
        </Typography>
        <Typography variant="h3" className="mt-1">
          {invite?.workspaceName}
        </Typography>
        <div className="mt-2">
          <Badge>{invite?.role ?? 'member'}</Badge>
        </div>
      </div>

      {user ? (
        <div className="space-y-3">
          <Button onClick={handleAccept} className="w-full" loading={status === 'accepting'}>
            {t('acceptButton')}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => router.push('/dashboard')}>
            {t('declineButton')}
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <Typography variant="bodySm" className="text-neutral-500">
            {t('loginFirst')}
          </Typography>
          <Button
            className="w-full"
            onClick={() => router.push(`/login?returnTo=/invite/${token}`)}
          >
            {t('signIn')}
          </Button>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => router.push(`/signup?returnTo=/invite/${token}`)}
          >
            {t('createAccount')}
          </Button>
        </div>
      )}
    </div>
  );
}
