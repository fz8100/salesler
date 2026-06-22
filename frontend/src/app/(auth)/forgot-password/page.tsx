'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useForgotPasswordMutation } from '@/store/api/authApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import { Mail, CheckCircle } from 'lucide-react';

const schema = z.object({
  email: z.string().email(),
});

type FormData = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const t = useTranslations('auth.forgotPassword');
  const tLogin = useTranslations('auth.login');
  const [serverError, setServerError] = useState('');
  const [success, setSuccess] = useState(false);
  const [forgotPassword, { isLoading }] = useForgotPasswordMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setServerError('');
    try {
      await forgotPassword({ email: data.email }).unwrap();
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

      {success ? (
        <div className="rounded-lg border border-primary-200 bg-primary-50 p-4 text-center">
          <CheckCircle className="mx-auto mb-2 h-8 w-8 text-primary-600" />
          <Typography variant="bodyMd" className="text-primary-700">
            {t('success')}
          </Typography>
        </div>
      ) : (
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
            label={tLogin('fields.email')}
            leftIcon={<Mail className="h-4 w-4" />}
            error={errors.email?.message}
            {...register('email')}
          />

          <Button type="submit" loading={isLoading} className="w-full">
            {isLoading ? t('submitting') : t('submit')}
          </Button>
        </form>
      )}

      <footer className="mt-6 text-center">
        <Link href="/login" className="text-sm font-medium text-primary-600 hover:text-primary-700 transition-colors">
          {t('backToLogin')}
        </Link>
      </footer>
    </section>
  );
}
