'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/apiClient';
import { setSession } from '@/lib/authClient';
import type { User } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

type FormData = z.infer<typeof schema>;

interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  user: User;
}

export default function LoginForm() {
  const router = useRouter();
  const t = useTranslations('auth.login');
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setServerError('');
    try {
      const result = await apiClient.post<LoginResponse>('/auth/login', data);
      setSession(result.accessToken, result.expiresIn, result.user);

      if (result.user.isSuperAdmin) {
        router.push('/admin');
      } else if (result.user.onboardingStep < 4) {
        router.push('/onboarding');
      } else {
        router.push('/dashboard');
      }
    } catch (err) {
      const error = err as { code?: string; message?: string };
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
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError && (
        <div role="alert" className="rounded border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">
            {serverError}
          </Typography>
        </div>
      )}

      <fieldset className="space-y-1">
        <Typography as="label" variant="label" htmlFor="email">
          {t('fields.email')}
        </Typography>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          error={!!errors.email}
          {...register('email')}
        />
        {errors.email && (
          <Typography variant="bodyXs" role="alert" className="text-red-500">
            {errors.email.message}
          </Typography>
        )}
      </fieldset>

      <fieldset className="space-y-1">
        <div className="flex items-center justify-between">
          <Typography as="label" variant="label" htmlFor="password">
            {t('fields.password')}
          </Typography>
          <a
            href="/forgot-password"
            className="text-sm text-accent-600 hover:text-accent-700"
          >
            {t('forgotPassword')}
          </a>
        </div>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          error={!!errors.password}
          {...register('password')}
        />
      </fieldset>

      <Button type="submit" loading={isSubmitting} className="w-full">
        {isSubmitting ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
