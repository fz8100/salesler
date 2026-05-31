'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';

const schema = z.object({
  email: z.string().email(),
  role: z.enum(['owner', 'member']),
  personalMessage: z.string().max(280).optional(),
});

type FormData = z.infer<typeof schema>;

interface InviteModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export default function InviteModal({ onClose, onSuccess }: InviteModalProps) {
  const t = useTranslations('settings.team.inviteModal');
  const tErrors = useTranslations('settings.team.errors');
  const user = getUser();
  const [serverError, setServerError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { role: 'member' },
  });

  const onSubmit = async (data: FormData) => {
    if (!user?.workspaceId) return;
    setServerError('');
    try {
      await apiClient.post(`/workspaces/${user.workspaceId}/invites`, {
        email: data.email,
        role: data.role,
        personalMessage: data.personalMessage || undefined,
      });
      onSuccess();
    } catch (err) {
      const error = err as { code?: string; message?: string };
      if (error.code === 'TIER_LIMIT_REACHED') {
        setServerError(tErrors('seatLimit'));
      } else {
        setServerError(error.message ?? tErrors('generic'));
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-overlay">
        <Typography variant="h3" className="mb-4">
          {t('title')}
        </Typography>

        {serverError && (
          <div role="alert" className="mb-4 rounded border border-red-200 bg-red-50 p-3">
            <Typography variant="bodySm" className="text-red-600">
              {serverError}
            </Typography>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <fieldset className="space-y-1">
            <Typography as="label" variant="label" htmlFor="invite-email">
              {t('emailLabel')}
            </Typography>
            <Input
              id="invite-email"
              type="email"
              placeholder={t('emailPlaceholder')}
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
            <Typography as="label" variant="label" htmlFor="invite-role">
              {t('roleLabel')}
            </Typography>
            <select
              id="invite-role"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
              {...register('role')}
            >
              <option value="member">Member</option>
              <option value="owner">Owner</option>
            </select>
          </fieldset>

          <fieldset className="space-y-1">
            <Typography as="label" variant="label" htmlFor="invite-message">
              {t('messageLabel')}
            </Typography>
            <textarea
              id="invite-message"
              rows={2}
              maxLength={280}
              placeholder={t('messagePlaceholder')}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-500/20"
              {...register('personalMessage')}
            />
          </fieldset>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {isSubmitting ? t('submitting') : t('submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
