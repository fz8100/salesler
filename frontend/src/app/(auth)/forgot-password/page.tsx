'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';

const schema = z.object({
  email: z.string().email(),
});

type FormData = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const t = useTranslations('auth.forgotPassword');
  const [serverError, setServerError] = useState('');
  const [success, setSuccess] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setServerError('');
    try {
      await apiClient.post('/auth/forgot-password', data);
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

      {success ? (
        <div className="rounded border border-accent-200 bg-accent-50 p-4 text-center">
          <Typography variant="bodyMd" className="text-accent-700">
            {t('success')}
          </Typography>
        </div>
      ) : (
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
              Email address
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

          <Button type="submit" loading={isSubmitting} className="w-full">
            {isSubmitting ? t('submitting') : t('submit')}
          </Button>
        </form>
      )}

      <footer className="mt-6 text-center">
        <a href="/login" className="text-sm text-accent-600 hover:text-accent-700">
          {t('backToLogin')}
        </a>
      </footer>
    </section>
  );
}
