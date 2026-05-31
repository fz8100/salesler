'use client';

import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';

export default function VerifyEmailContent() {
  const t = useTranslations('auth.verifyEmail');
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');
  const userId = searchParams.get('u');

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current || !token || !userId) {
      if (!token || !userId) setStatus('error');
      return;
    }
    attempted.current = true;

    apiClient
      .get(`/auth/verify-email?token=${encodeURIComponent(token)}&u=${encodeURIComponent(userId)}`)
      .then(() => {
        setStatus('success');
        setTimeout(() => router.push('/login?verified=true'), 2000);
      })
      .catch(() => {
        setStatus('error');
      });
  }, [token, userId, router]);

  return (
    <section className="text-center space-y-4">
      {status === 'verifying' && (
        <>
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-accent-500 border-t-transparent" />
          <Typography variant="bodyMd">{t('verifying')}</Typography>
        </>
      )}

      {status === 'success' && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-accent-100">
            <svg className="h-6 w-6 text-accent-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <Typography variant="h3" className="text-accent-600">
            {t('success')}
          </Typography>
        </>
      )}

      {status === 'error' && (
        <>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
            <svg className="h-6 w-6 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <Typography variant="bodyMd" className="text-red-600">
            {t('error')}
          </Typography>
          <a href="/login" className="text-sm text-accent-600 hover:text-accent-700">
            {t('resend')}
          </a>
        </>
      )}
    </section>
  );
}
