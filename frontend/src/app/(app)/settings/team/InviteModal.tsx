'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X, Mail, AlertCircle } from 'lucide-react';
import { useAppSelector } from '@/store/hooks';
import { useSendInviteMutation, useAddSeatMutation } from '@/store/api/settingsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import UpgradeModal from '@/components/UpgradeModal';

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
  const user = useAppSelector((s) => s.auth.user);
  const [serverError, setServerError] = useState('');
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  // G11: Seat-purchase confirmation state
  const [seatPurchase, setSeatPurchase] = useState<{ seatPrice: number; formData: FormData } | null>(null);
  const [purchasingSeat, setPurchasingSeat] = useState(false);

  const [sendInvite] = useSendInviteMutation();
  const [addSeat] = useAddSeatMutation();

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
    setSeatPurchase(null);
    try {
      await sendInvite({
        workspaceId: user.workspaceId,
        email: data.email,
        role: data.role,
        personalMessage: data.personalMessage,
      }).unwrap();
      onSuccess();
    } catch (err) {
      const error = err as { status?: number; code?: string; message?: string; data?: { error?: { code?: string; message?: string; details?: Record<string, unknown> } } };
      const errCode = error.status === 402 || error.data?.error?.code === 'TIER_LIMIT_REACHED';
      if (errCode) {
        // G11: Check if this is a seat-purchase case (Team tier at seat limit)
        const details = error.data?.error?.details as { action?: string; seatPrice?: number } | undefined;
        if (details?.action === 'add_seat' && details?.seatPrice) {
          setSeatPurchase({ seatPrice: details.seatPrice, formData: data });
        } else {
          setShowUpgradeModal(true);
        }
      } else {
        setServerError(error.data?.error?.message ?? error.message ?? tErrors('generic'));
      }
    }
  };

  // G11: Purchase seat then retry invite with stored form data
  const handlePurchaseSeat = async () => {
    if (!user?.workspaceId || !seatPurchase) return;
    setPurchasingSeat(true);
    try {
      await addSeat().unwrap();
      // Retry the invite with stored form data
      await sendInvite({
        workspaceId: user.workspaceId,
        email: seatPurchase.formData.email,
        role: seatPurchase.formData.role,
        personalMessage: seatPurchase.formData.personalMessage,
      }).unwrap();
      onSuccess();
    } catch (err) {
      const error = err as { status?: number; data?: { error?: { code?: string; message?: string } } };
      setServerError(error.data?.error?.message ?? tErrors('generic'));
    } finally {
      setPurchasingSeat(false);
      setSeatPurchase(null);
    }
  };

  if (showUpgradeModal) {
    return (
      <UpgradeModal
        open
        onClose={onClose}
        feature="team_features"
        currentTier={(user?.tier ?? 'free') as 'free' | 'solo' | 'team'}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-full max-w-md animate-scale-in rounded-xl border-2 border-neutral-200 bg-white p-6 shadow-overlay">
        <div className="mb-4 flex items-center justify-between">
          <Typography variant="h3">
            {t('title')}
          </Typography>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-neutral-400 transition-all duration-200 hover:bg-neutral-100 hover:text-neutral-600 active:scale-95"
            aria-label={t('close')}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* G11: Seat purchase confirmation */}
        {seatPurchase && (
          <div className="mb-4 flex flex-col gap-3 rounded-xl border-2 border-blue-200 bg-blue-50 p-4">
            <Typography variant="bodySm" className="text-blue-700">
              Adding this member requires 1 more seat at ${(seatPurchase.seatPrice / 100).toFixed(0)}/month. Continue?
            </Typography>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={() => setSeatPurchase(null)}>
                {t('cancel')}
              </Button>
              <Button size="sm" onClick={handlePurchaseSeat} loading={purchasingSeat}>
                {t('purchaseSeat') ?? 'Purchase seat & invite'}
              </Button>
            </div>
          </div>
        )}

        {serverError && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl border-2 border-red-200 bg-red-50 p-3">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
            <Typography variant="bodySm" className="text-red-600">
              {serverError}
            </Typography>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          <Input
            label={t('emailLabel')}
            id="invite-email"
            type="email"
            placeholder={t('emailPlaceholder')}
            error={errors.email?.message}
            leftIcon={<Mail className="h-4 w-4" />}
            {...register('email')}
          />

          <fieldset className="space-y-1.5">
            <Typography variant="label" as="label" htmlFor="invite-role" className="block">
              {t('roleLabel')}
            </Typography>
            <select
              id="invite-role"
              className="w-full h-12 rounded-lg border-2 border-neutral-300 px-3 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-500 focus-visible:border-primary-500"
              {...register('role')}
            >
              <option value="member">{t('member')}</option>
              <option value="owner">{t('owner')}</option>
            </select>
          </fieldset>

          <fieldset className="space-y-1.5">
            <Typography variant="label" as="label" htmlFor="invite-message" className="block">
              {t('messageLabel')}
            </Typography>
            <textarea
              id="invite-message"
              rows={2}
              maxLength={280}
              placeholder={t('messagePlaceholder')}
              className="w-full rounded-lg border-2 border-neutral-300 px-3 py-2 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-500 focus-visible:border-primary-500"
              {...register('personalMessage')}
            />
          </fieldset>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} className="active:scale-95 transition-all duration-200">
              {t('cancel')}
            </Button>
            <Button type="submit" loading={isSubmitting} className="active:scale-95 transition-all duration-200">
              {isSubmitting ? t('submitting') : t('submit')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
