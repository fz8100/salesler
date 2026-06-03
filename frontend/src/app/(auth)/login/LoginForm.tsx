'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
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
});

type FormData = z.infer<typeof schema>;

export default function LoginForm() {
  const t = useTranslations('auth.login');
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
          <label htmlFor="password" className="text-sm font-medium text-slate-700">
            {t('fields.password')}
          </label>
          <a
            href="/forgot-password"
            className="text-sm text-accent-600 hover:text-accent-700 transition-colors"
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

      <Button type="submit" loading={isLoggingIn} className="w-full">
        {isLoggingIn ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
