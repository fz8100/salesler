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

const personSchema = z.object({
  firstName: z.string().min(1).max(100).trim(),
  lastName: z.string().max(100).trim().optional(),
  email: z.string().email().toLowerCase().trim(),
  phone: z.string().max(50).optional(),
  companyName: z.string().max(200).optional(),
  title: z.string().max(200).optional(),
  notes: z.string().max(10000).optional(),
});

const companySchema = z.object({
  name: z.string().min(1).max(200).trim(),
  domain: z.string().max(200).optional(),
  website: z.string().url().optional().or(z.literal('')),
  industry: z.string().max(100).optional(),
  notes: z.string().max(10000).optional(),
});

type PersonForm = z.infer<typeof personSchema>;
type CompanyForm = z.infer<typeof companySchema>;

interface NewContactModalProps {
  defaultType: 'person' | 'company';
  onClose: () => void;
  onSuccess: () => void;
}

export default function NewContactModal({ defaultType, onClose, onSuccess }: NewContactModalProps) {
  const t = useTranslations('contacts.newModal');
  const tc = useTranslations('common.actions');
  const [type, setType] = useState<'person' | 'company'>(defaultType);
  const [error, setError] = useState('');

  const personForm = useForm<PersonForm>({
    resolver: zodResolver(personSchema),
  });

  const companyForm = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
  });

  const isPerson = type === 'person';
  const isSubmitting = isPerson ? personForm.formState.isSubmitting : companyForm.formState.isSubmitting;

  const handlePersonSubmit = async (data: PersonForm) => {
    setError('');
    try {
      await apiClient.post('/contacts', data);
      window.dispatchEvent(new Event('salesler:push-prompt'));
      onSuccess();
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleCompanySubmit = async (data: CompanyForm) => {
    setError('');
    try {
      // Clean up empty website string before sending
      const cleaned = { ...data };
      if (!cleaned.website) delete cleaned.website;
      await apiClient.post('/companies', cleaned);
      onSuccess();
    } catch {
      setError(t('errors.generic'));
    }
  };

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel={isPerson ? t('titlePerson') : t('titleCompany')}>
        <div className="border-b border-slate-200 p-4">
          <div className="flex items-center justify-between">
            <Typography variant="h3">
              {isPerson ? t('titlePerson') : t('titleCompany')}
            </Typography>
            <button
              onClick={onClose}
              aria-label={t('close')}
              className="min-h-11 min-w-11 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Type toggle */}
          <div className="mt-3 flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                isPerson
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
              onClick={() => setType('person')}
            >
              {t('typePerson')}
            </button>
            <button
              className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                !isPerson
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
              onClick={() => setType('company')}
            >
              {t('typeCompany')}
            </button>
          </div>
        </div>

        <div className="p-4">
          {error && (
            <div role="alert" className="mb-4 rounded border border-red-200 bg-red-50 p-3">
              <Typography variant="bodySm" className="text-red-600">{error}</Typography>
            </div>
          )}

          {isPerson ? (
            <form onSubmit={personForm.handleSubmit(handlePersonSubmit)} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Typography variant="label" as="label" htmlFor="firstName" className="mb-1 block">
                    {t('fields.firstName')}
                  </Typography>
                  <Input
                    id="firstName"
                    {...personForm.register('firstName')}
                    error={!!personForm.formState.errors.firstName}
                  />
                </div>
                <div>
                  <Typography variant="label" as="label" htmlFor="lastName" className="mb-1 block">
                    {t('fields.lastName')}
                  </Typography>
                  <Input
                    id="lastName"
                    {...personForm.register('lastName')}
                  />
                </div>
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="email" className="mb-1 block">
                  {t('fields.email')}
                </Typography>
                <Input
                  id="email"
                  type="email"
                  {...personForm.register('email')}
                  error={!!personForm.formState.errors.email}
                />
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="title" className="mb-1 block">
                  {t('fields.title')}
                </Typography>
                <Input id="title" {...personForm.register('title')} />
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="phone" className="mb-1 block">
                  {t('fields.phone')}
                </Typography>
                <Input id="phone" type="tel" {...personForm.register('phone')} />
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="companyName" className="mb-1 block">
                  {t('fields.company')}
                </Typography>
                <Input id="companyName" {...personForm.register('companyName')} />
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="personNotes" className="mb-1 block">
                  {t('fields.notes')}
                </Typography>
                <textarea
                  id="personNotes"
                  rows={2}
                  className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                  {...personForm.register('notes')}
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
          ) : (
            <form onSubmit={companyForm.handleSubmit(handleCompanySubmit)} className="space-y-3">
              <div>
                <Typography variant="label" as="label" htmlFor="companyNameField" className="mb-1 block">
                  {t('fields.name')}
                </Typography>
                <Input
                  id="companyNameField"
                  {...companyForm.register('name')}
                  error={!!companyForm.formState.errors.name}
                />
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="domain" className="mb-1 block">
                  {t('fields.domain')}
                </Typography>
                <Input id="domain" {...companyForm.register('domain')} placeholder="acme.com" />
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="website" className="mb-1 block">
                  {t('fields.website')}
                </Typography>
                <Input
                  id="website"
                  type="url"
                  {...companyForm.register('website')}
                  placeholder="https://acme.com"
                  error={!!companyForm.formState.errors.website}
                />
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="industry" className="mb-1 block">
                  {t('fields.industry')}
                </Typography>
                <Input id="industry" {...companyForm.register('industry')} />
              </div>
              <div>
                <Typography variant="label" as="label" htmlFor="companyNotes" className="mb-1 block">
                  {t('fields.notes')}
                </Typography>
                <textarea
                  id="companyNotes"
                  rows={2}
                  className="w-full rounded border border-slate-300 px-3 py-2 text-sm placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
                  {...companyForm.register('notes')}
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
          )}
        </div>
    </ResponsiveDialog>
  );
}
