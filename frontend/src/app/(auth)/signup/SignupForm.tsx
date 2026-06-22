'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/hooks/useAuth';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import { User, Mail, Lock, CheckCircle } from 'lucide-react';

type FormData = {
  name: string;
  email: string;
  password: string;
};

export default function SignupForm() {
  const t = useTranslations('auth.signup');
  const tErrors = useTranslations('auth.signup.errors');
  const [serverError, setServerError] = useState('');
  const [success, setSuccess] = useState(false);
  const { register: registerUser, isRegistering } = useAuth();

  const schema = z.object({
    name: z.string().min(1, tErrors('nameRequired')).max(100),
    email: z.string().email(tErrors('invalidEmail')),
    password: z.string().min(8, tErrors('passwordMinLength')),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  const onSubmit = async (data: FormData) => {
    setServerError('');
    try {
      await registerUser(data);
      setSuccess(true);
    } catch (err: unknown) {
      const apiError = err as { data?: { error?: { message?: string } } };
      setServerError(apiError?.data?.error?.message || t('errors.generic'));
    }
  };

  if (success) {
    return (
      <div className="rounded-lg border border-primary-200 bg-primary-50 p-4 text-center">
        <CheckCircle className="mx-auto mb-2 h-8 w-8 text-primary-600" />
        <Typography variant="bodyMd" className="text-primary-700">
          {t('success')}
        </Typography>
      </div>
    );
  }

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
        id="name"
        type="text"
        autoComplete="name"
        label={t('fields.name')}
        leftIcon={<User className="h-4 w-4" />}
        error={errors.name?.message}
        {...register('name')}
      />

      <Input
        id="email"
        type="email"
        autoComplete="email"
        label={t('fields.email')}
        leftIcon={<Mail className="h-4 w-4" />}
        error={errors.email?.message}
        {...register('email')}
      />

      <Input
        id="password"
        type="password"
        autoComplete="new-password"
        label={t('fields.password')}
        leftIcon={<Lock className="h-4 w-4" />}
        error={errors.password?.message}
        {...register('password')}
      />

      <Button type="submit" loading={isRegistering} className="w-full">
        {isRegistering ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
