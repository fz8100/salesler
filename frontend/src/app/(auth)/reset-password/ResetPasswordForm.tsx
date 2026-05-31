'use client';

import { useState, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';

const schema = z
  .object({
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });

type FormData = z.infer<typeof schema>;

export default function ResetPasswordForm() {
  const t = useTranslations('auth.resetPassword');
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get('token');
  const userId = searchParams.get('u');

  const [serverError, setServerError] = useState('');
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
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
        <Typography variant="h3">{t('invalidLink')}</Typography>
        <a href="/forgot-password" className="text-sm text-accent-600 hover:text-accent-700">
          {t('requestNew')}
        </a>
      </section>
    );
  }

  if (success) {
    return (
      <section className="text-center space-y-4">
        <Typography variant="h3" className="text-accent-600">
          {t('success')}
        </Typography>
      </section>
    );
  }

  const onSubmit = async (data: FormData) => {
    setServerError('');
    try {
      await apiClient.post('/auth/reset-password', {
        token,
        userId,
        password: data.password,
      });
      setSuccess(true);
    } catch {
      setServerError(t('errors.generic'));
    }
  };

  return (
    <section>
      <header className="mb-6 text-center">
        <Typography variant="h3">{t('title')}</Typography>
        <Typography variant="bodySm" className="mt-1 text-slate-500">
          {t('subtitle')}
        </Typography>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {serverError && (
          <div role="alert" className="rounded border border-red-200 bg-red-50 p-3">
            <Typography variant="bodySm" className="text-red-600">
              {serverError}
            </Typography>
          </div>
        )}

        <fieldset className="space-y-1">
          <Typography as="label" variant="label" htmlFor="password">
            {t('fields.password')}
          </Typography>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            error={!!errors.password}
            {...register('password')}
          />
          {errors.password && (
            <Typography variant="bodyXs" role="alert" className="text-red-500">
              {errors.password.message}
            </Typography>
          )}
        </fieldset>

        <fieldset className="space-y-1">
          <Typography as="label" variant="label" htmlFor="confirmPassword">
            {t('fields.confirmPassword')}
          </Typography>
          <Input
            id="confirmPassword"
            type="password"
            autoComplete="new-password"
            error={!!errors.confirmPassword}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword && (
            <Typography variant="bodyXs" role="alert" className="text-red-500">
              {errors.confirmPassword.message}
            </Typography>
          )}
        </fieldset>

        <Button type="submit" loading={isSubmitting} className="w-full">
          {isSubmitting ? t('submitting') : t('submit')}
        </Button>
      </form>
    </section>
  );
}
