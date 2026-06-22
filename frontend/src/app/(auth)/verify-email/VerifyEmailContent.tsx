'use client';

import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useVerifyEmailQuery } from '@/store/api/authApi';
import Typography from '@/components/Typography';
import { CheckCircle, XCircle, Loader2 } from 'lucide-react';

export default function VerifyEmailContent() {
  const t = useTranslations('auth.verifyEmail');
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token') ?? '';
  const userId = searchParams.get('u') ?? '';

  const { isLoading, isSuccess, isError } = useVerifyEmailQuery(
    { token, userId },
    { skip: !token || !userId },
  );

  useEffect(() => {
    if (isSuccess) {
      const timer = setTimeout(() => router.push('/login?verified=true'), 2000);
      return () => clearTimeout(timer);
    }
  }, [isSuccess, router]);

  const status = isLoading ? 'verifying' : isSuccess ? 'success' : 'error';

  return (
    <section className="text-center space-y-4">
      {status === 'verifying' && (
        <div className="animate-fade-in-up">
          <Loader2 className="mx-auto h-10 w-10 text-primary-500 animate-spin" />
          <Typography variant="bodyMd" className="mt-4">{t('verifying')}</Typography>
        </div>
      )}

      {status === 'success' && (
        <div className="animate-fade-in-up">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-100">
            <CheckCircle className="h-7 w-7 text-primary-600" />
          </div>
          <Typography variant="h3" className="mt-3 text-primary-600">
            {t('success')}
          </Typography>
        </div>
      )}

      {status === 'error' && (
        <div className="animate-fade-in-up">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100">
            <XCircle className="h-7 w-7 text-red-600" />
          </div>
          <Typography variant="bodyMd" className="mt-3 text-red-600">
            {t('error')}
          </Typography>
          <Link href="/login" className="mt-2 inline-block text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors">
            {t('resend')}
          </Link>
        </div>
      )}
    </section>
  );
}
