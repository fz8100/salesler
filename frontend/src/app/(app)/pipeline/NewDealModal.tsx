'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X, AlertCircle } from 'lucide-react';
import { useCreateDealMutation } from '@/store/api/dealsApi';
import { useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import UpgradeModal from '@/components/UpgradeModal';
import type { PipelineStage } from './page';

const schema = z.object({
  name: z.string().min(1).max(200).trim(),
  value: z.number().int().min(0),
  stage: z.string().min(1),
  contactName: z.string().max(200).optional(),
  companyName: z.string().max(200).optional(),
  closeDate: z.string().optional(),
  notes: z.string().max(10000).optional(),
});

type FormData = z.infer<typeof schema>;

interface NewDealModalProps {
  stages: PipelineStage[];
  onClose: () => void;
  onSuccess: () => void;
}

export default function NewDealModal({ stages, onClose, onSuccess }: NewDealModalProps) {
  const t = useTranslations('pipeline.newModal');
  const tc = useTranslations('common.actions');
  const user = useAppSelector((s) => s.auth.user);
  const [error, setError] = useState('');
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [createDeal, { isLoading: creating }] = useCreateDealMutation();

  const nonTerminalStages = stages.filter((s) => !s.isTerminal);
  const defaultStage = nonTerminalStages[0]?.id ?? stages[0]?.id ?? '';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { stage: defaultStage, value: 0 },
  });

  const onSubmit = async (data: FormData) => {
    setError('');
    try {
      await createDeal(data).unwrap();
      // Trigger contextual push notification prompt after first deal creation
      window.dispatchEvent(new Event('salesler:push-prompt'));
      onSuccess();
    } catch (err) {
      const status = (err as { status?: number }).status;
      if (status === 402) {
        setShowUpgrade(true);
      } else {
        setError(t('errors.generic'));
      }
    }
  };

  if (showUpgrade) {
    return (
      <UpgradeModal
        open
        onClose={onClose}
        title="Deal limit reached"
        description="You've reached the maximum number of active deals on your current plan. Upgrade to add more deals."
        currentTier={(user?.tier ?? 'free') as 'free' | 'solo' | 'team'}
      />
    );
  }

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel={t('title')}>
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <Typography variant="h3">{t('title')}</Typography>
          <button
            onClick={onClose}
            aria-label={tc('close')}
            className="min-h-11 min-w-11 rounded-xl border-2 border-transparent p-1 text-slate-400 transition-all duration-200 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-600 active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 p-4">
          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border-2 border-red-200 bg-red-50 p-3 animate-scale-in">
              <AlertCircle className="h-4 w-4 flex-shrink-0 text-red-500" />
              <Typography variant="bodySm" className="text-red-600">{error}</Typography>
            </div>
          )}

          <Input
            id="name"
            label={t('fields.name')}
            {...register('name')}
            error={errors.name?.message || (errors.name ? t('fields.name') + ' is required' : undefined)}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              id="value"
              label={t('fields.value')}
              type="number"
              min={0}
              {...register('value', { valueAsNumber: true })}
              error={errors.value?.message || (errors.value ? 'Invalid value' : undefined)}
            />
            <div>
              <label
                htmlFor="stage"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                {t('fields.stage')}
              </label>
              <select
                id="stage"
                {...register('stage')}
                className="h-12 min-h-[48px] w-full rounded-lg border-2 border-slate-300 bg-white px-3 text-sm transition-all duration-200 hover:border-accent-400 focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
              >
                {nonTerminalStages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <Input
            id="contactName"
            label={t('fields.contactName')}
            {...register('contactName')}
          />

          <Input
            id="companyName"
            label={t('fields.companyName')}
            {...register('companyName')}
          />

          <Input
            id="closeDate"
            label={t('fields.closeDate')}
            type="date"
            {...register('closeDate')}
          />

          <div>
            <label
              htmlFor="dealNotes"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              {t('fields.notes')}
            </label>
            <textarea
              id="dealNotes"
              rows={2}
              className="w-full rounded-lg border-2 border-slate-300 px-3 py-2 text-sm placeholder-slate-400 transition-all duration-200 hover:border-accent-400 focus-visible:border-accent-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500 focus-visible:ring-offset-2"
              {...register('notes')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={onClose}>
              {tc('cancel')}
            </Button>
            <Button type="submit" loading={isSubmitting || creating}>
              {isSubmitting || creating ? t('submitting') : t('submit')}
            </Button>
          </div>
        </form>
    </ResponsiveDialog>
  );
}
