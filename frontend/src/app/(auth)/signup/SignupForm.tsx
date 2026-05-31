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
  name: z.string().min(1, 'Name is required').max(100),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

type FormData = z.infer<typeof schema>;

export default function SignupForm() {
  const t = useTranslations('auth.signup');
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
      await apiClient.post('/auth/signup', data);
      setSuccess(true);
    } catch {
      setServerError(t('errors.generic'));
    }
  };

  if (success) {
    return (
      <div className="rounded border border-accent-200 bg-accent-50 p-4 text-center">
        <Typography variant="bodyMd" className="text-accent-700">
          {t('success')}
        </Typography>
      </div>
    );
  }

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
        <Typography as="label" variant="label" htmlFor="name">
          {t('fields.name')}
        </Typography>
        <Input
          id="name"
          type="text"
          autoComplete="name"
          error={!!errors.name}
          {...register('name')}
        />
        {errors.name && (
          <Typography variant="bodyXs" role="alert" className="text-red-500">
            {errors.name.message}
          </Typography>
        )}
      </fieldset>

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

      <Button type="submit" loading={isSubmitting} className="w-full">
        {isSubmitting ? t('submitting') : t('submit')}
      </Button>
    </form>
  );
}
