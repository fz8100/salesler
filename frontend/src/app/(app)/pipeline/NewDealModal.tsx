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
import ResponsiveDialog from '@/components/ResponsiveDialog';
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
  const [error, setError] = useState('');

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
      await apiClient.post('/deals', data);
      // Trigger contextual push notification prompt after first deal creation
      window.dispatchEvent(new Event('salesler:push-prompt'));
      onSuccess();
    } catch {
      setError(t('errors.generic'));
    }
  };

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel={t('title')}>
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <Typography variant="h3">{t('title')}</Typography>
          <button
            onClick={onClose}
            aria-label={tc('close')}
            className="min-h-11 min-w-11 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-3 p-4">
          {error && (
            <div role="alert" className="rounded border border-red-200 bg-red-50 p-3">
              <Typography variant="bodySm" className="text-red-600">{error}</Typography>
            </div>
          )}

          <div>
            <Typography variant="label" as="label" htmlFor="name" className="mb-1 block">
              {t('fields.name')}
            </Typography>
            <Input id="name" {...register('name')} error={!!errors.name} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Typography variant="label" as="label" htmlFor="value" className="mb-1 block">
                {t('fields.value')}
              </Typography>
              <Input
                id="value"
                type="number"
                min={0}
                {...register('value', { valueAsNumber: true })}
                error={!!errors.value}
              />
            </div>
            <div>
              <Typography variant="label" as="label" htmlFor="stage" className="mb-1 block">
                {t('fields.stage')}
              </Typography>
              <select
                id="stage"
                {...register('stage')}
                className="h-10 w-full rounded border border-slate-300 bg-white px-3 text-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
              >
                {nonTerminalStages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <Typography variant="label" as="label" htmlFor="contactName" className="mb-1 block">
              {t('fields.contactName')}
            </Typography>
            <Input id="contactName" {...register('contactName')} />
          </div>

          <div>
            <Typography variant="label" as="label" htmlFor="companyName" className="mb-1 block">
              {t('fields.companyName')}
            </Typography>
            <Input id="companyName" {...register('companyName')} />
          </div>

          <div>
            <Typography variant="label" as="label" htmlFor="closeDate" className="mb-1 block">
              {t('fields.closeDate')}
            </Typography>
            <Input id="closeDate" type="date" {...register('closeDate')} />
          </div>

          <div>
            <Typography variant="label" as="label" htmlFor="dealNotes" className="mb-1 block">
              {t('fields.notes')}
            </Typography>
            <textarea
              id="dealNotes"
              rows={2}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
              {...register('notes')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" type="button" onClick={onClose}>
              {tc('cancel')}
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {isSubmitting ? t('submitting') : t('submit')}
            </Button>
          </div>
        </form>
    </ResponsiveDialog>
  );
}
