'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/hooks/useAuth';
import type { ApiError } from '@/store/baseQuery';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import { Mail, Lock } from 'lucide-react';

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  rememberMe: z.boolean().optional(),
});

type FormData = z.infer<typeof schema>;

export default function LoginForm() {
  const t = useTranslations('auth.login');
  const searchParams = useSearchParams();
  const verified = searchParams.get('verified');
  const [serverError, setServerError] = useState('');
  const { login, isLoggingIn } = useAuth();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setServerError('');
    try {
      await login(data);
    } catch (err) {
      const error = err as ApiError;
      if (error.code === 'EMAIL_NOT_VERIFIED') {
        setServerError(t('errors.emailNotVerified'));
      } else if (error.code === 'AUTHENTICATION_REQUIRED') {
        setServerError(t('errors.invalidCredentials'));
      } else {
        setServerError(t('errors.generic'));
      }
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} method="post" noValidate className="space-y-4">
      {verified === 'true' && (
        <div role="status" className="rounded-lg border border-primary-200 bg-primary-50 p-3">
          <Typography variant="bodySm" className="text-primary-700">
            {t('emailVerified')}
          </Typography>
        </div>
      )}
      {verified === 'false' && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">
            {t('errors.verificationFailed')}
          </Typography>
        </div>
      )}
      {serverError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">
            {serverError}
          </Typography>
        </div>
      )}

      <Input
        id="email"
        type="email"
        autoComplete="email"
        label={t('fields.email')}
        leftIcon={<Mail className="h-4 w-4" />}
        error={errors.email?.message}
        {...register('email')}
      />

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <Typography variant="label" as="label" htmlFor="password">
            {t('fields.password')}
          </Typography>
          <a
            href="/forgot-password"
            className="text-sm text-primary-600 hover:text-primary-700 transition-colors"
          >
            {t('forgotPassword')}
          </a>
        </div>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          leftIcon={<Lock className="h-4 w-4" />}
          error={errors.password?.message}
          {...register('password')}
        />
      </div>

      <Typography variant="label" as="label" className="flex items-center gap-2">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-neutral-300 text-primary-600 focus:ring-primary-500"
          {...register('rememberMe')}
        />
        <Typography variant="bodySm" className="text-neutral-600">{t('rememberMe')}</Typography>
      </Typography>

      <Button type="submit" loading={isLoggingIn} className="w-full">
        {isLoggingIn ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
