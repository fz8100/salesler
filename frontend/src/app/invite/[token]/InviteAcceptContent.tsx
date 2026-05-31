'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';

interface InviteDetails {
  email: string;
  role: string;
  workspaceName: string;
  inviterName: string;
  expiresAt: string;
}

export default function InviteAcceptContent() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const t = useTranslations('invite');
  const user = getUser();

  const [invite, setInvite] = useState<InviteDetails | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'accepting' | 'success' | 'error'>(
    'loading',
  );
  const [errorMessage, setErrorMessage] = useState('');
  const fetched = useRef(false);

  useEffect(() => {
    if (fetched.current) return;
    fetched.current = true;

    const load = async () => {
      try {
        const data = await apiClient.get<InviteDetails>(`/invites/${token}`);
        setInvite(data);
        setStatus('ready');
      } catch (err) {
        const error = err as { code?: string; message?: string };
        setStatus('error');
        if (error.message?.includes('expired')) {
          setErrorMessage(t('expired'));
        } else if (error.message?.includes('cancelled')) {
          setErrorMessage(t('cancelled'));
        } else if (error.message?.includes('accepted')) {
          setErrorMessage(t('accepted'));
        } else {
          setErrorMessage(t('notFound'));
        }
      }
    };

    load();
  }, [token, t]);

  const handleAccept = async () => {
    if (!user) {
      // Not logged in — redirect to login with return URL
      router.push(`/login?returnTo=/invite/${token}`);
      return;
    }

    setStatus('accepting');
    try {
      const result = await apiClient.post<{
        workspaceId: string;
        workspaceName: string;
        role: string;
      }>(`/invites/${token}/accept`);

      setStatus('success');
      setTimeout(() => {
        router.push('/dashboard');
      }, 2000);
      // Use result to set success message with workspace name
      setErrorMessage(result.workspaceName);
    } catch (err) {
      const error = err as { message?: string };
      setStatus('error');
      setErrorMessage(error.message ?? t('errors.generic'));
    }
  };

  if (status === 'loading') {
    return (
      <div className="flex justify-center py-8">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
          <Typography variant="bodyLg" as="span" className="text-red-600">!</Typography>
        </div>
        <Typography variant="bodyMd">{errorMessage}</Typography>
        <Button variant="secondary" onClick={() => router.push('/login')}>
          Go to sign in
        </Button>
      </div>
    );
  }

  if (status === 'success') {
    return (
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-100">
          <Typography variant="bodyLg" as="span" className="text-accent-600">✓</Typography>
        </div>
        <Typography variant="h4">
          {t('success', { workspace: invite?.workspaceName ?? '' })}
        </Typography>
        <Typography variant="bodySm" className="text-slate-500">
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
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('asRole', { role: invite?.role ?? 'member' })}
        </Typography>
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
          <Typography variant="bodySm" className="text-slate-500">
            {t('loginFirst')}
          </Typography>
          <Button
            className="w-full"
            onClick={() => router.push(`/login?returnTo=/invite/${token}`)}
          >
            Sign in to accept
          </Button>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => router.push(`/signup?returnTo=/invite/${token}`)}
          >
            Create account
          </Button>
        </div>
      )}
    </div>
  );
}
