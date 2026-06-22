'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useResetPasswordMutation } from '@/store/api/authApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import { Lock, CheckCircle, AlertCircle } from 'lucide-react';

type FormData = {
  password: string;
  confirmPassword: string;
};

export default function ResetPasswordForm() {
  const t = useTranslations('auth.resetPassword');
  const tErrors = useTranslations('auth.resetPassword.errors');
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');
  const userId = searchParams.get('u');

  const [serverError, setServerError] = useState('');
  const [success, setSuccess] = useState(false);
  const [resetPassword, { isLoading }] = useResetPasswordMutation();

  const schema = z
    .object({
      password: z.string().min(8, tErrors('passwordMinLength')),
      confirmPassword: z.string().min(1, tErrors('confirmRequired')),
    })
    .refine((data) => data.password === data.confirmPassword, {
      path: ['confirmPassword'],
      message: tErrors('mismatch'),
    });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (success) {
      const timer = setTimeout(() => router.push('/login'), 3000);
      return () => clearTimeout(timer);
    }
  }, [success, router]);

  if (!token || !userId) {
    return (
      <section className="text-center space-y-4">
        <AlertCircle className="mx-auto h-10 w-10 text-red-400" />
        <Typography variant="h3">{t('invalidLink')}</Typography>
        <Link href="/forgot-password" className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors">
          {t('requestNew')}
        </Link>
      </section>
    );
  }

  if (success) {
    return (
      <section className="text-center space-y-4 animate-fade-in-up">
        <CheckCircle className="mx-auto h-10 w-10 text-primary-500" />
        <Typography variant="h3" className="text-primary-600">
          {t('success')}
        </Typography>
      </section>
    );
  }

  const onSubmit = async (data: FormData) => {
    setServerError('');
    try {
      await resetPassword({ token, userId, password: data.password }).unwrap();
      setSuccess(true);
    } catch {
      setServerError(t('errors.generic'));
    }
  };

  return (
    <section>
      <header className="mb-6 text-center">
        <Typography variant="h3">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-neutral-500">
          {t('subtitle')}
        </Typography>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} method="post" noValidate className="space-y-4">
        {serverError && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3">
            <Typography variant="bodySm" className="text-red-600">
              {serverError}
            </Typography>
          </div>
        )}

        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          label={t('fields.password')}
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.password?.message}
          {...register('password')}
        />

        <Input
          id="confirmPassword"
          type="password"
          autoComplete="new-password"
          label={t('fields.confirmPassword')}
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />

        <Button type="submit" loading={isLoading} className="w-full">
          {isLoading ? t('submitting') : t('submit')}
        </Button>
      </form>
    </section>
  );
}
