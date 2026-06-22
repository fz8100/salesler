'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  X,
  User,
  Building2,
  Mail,
  Phone,
  Briefcase,
  Globe,
  StickyNote,
} from 'lucide-react';
import { useCreateContactMutation, useCreateCompanyMutation } from '@/store/api/contactsApi';
import { useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import UpgradeModal from '@/components/UpgradeModal';
import Tabs from '@/components/Tabs';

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
  const user = useAppSelector((s) => s.auth.user);
  const [type, setType] = useState<'person' | 'company'>(defaultType);
  const [error, setError] = useState('');
  const [showUpgrade, setShowUpgrade] = useState(false);

  const [createContact, { isLoading: creatingContact }] = useCreateContactMutation();
  const [createCompany, { isLoading: creatingCompany }] = useCreateCompanyMutation();

  const personForm = useForm<PersonForm>({
    resolver: zodResolver(personSchema),
  });

  const companyForm = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
  });

  const isPerson = type === 'person';
  const isSubmitting = isPerson ? creatingContact : creatingCompany;

  const handlePersonSubmit = async (data: PersonForm) => {
    setError('');
    try {
      await createContact(data).unwrap();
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

  const handleCompanySubmit = async (data: CompanyForm) => {
    setError('');
    try {
      // Clean up empty website string before sending
      const cleaned = { ...data };
      if (!cleaned.website) delete cleaned.website;
      await createCompany(cleaned).unwrap();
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

  const typeTabs = [
    { label: t('typePerson'), value: 'person', icon: <User className="h-4 w-4" /> },
    { label: t('typeCompany'), value: 'company', icon: <Building2 className="h-4 w-4" /> },
  ];

  if (showUpgrade) {
    return (
      <UpgradeModal
        open
        onClose={onClose}
        title={isPerson ? 'Contact limit reached' : 'Company limit reached'}
        description="You've reached the maximum number of records on your current plan. Upgrade to add more."
        currentTier={(user?.tier ?? 'free') as 'free' | 'solo' | 'team'}
      />
    );
  }

  return (
    <ResponsiveDialog open onClose={onClose} ariaLabel={isPerson ? t('titlePerson') : t('titleCompany')}>
        <div className="border-b border-neutral-200 p-4">
          <div className="flex items-center justify-between">
            <Typography variant="h3">
              {isPerson ? t('titlePerson') : t('titleCompany')}
            </Typography>
            <button
              onClick={onClose}
              aria-label={t('close')}
              className="min-h-11 min-w-11 rounded-lg p-1 text-neutral-400 transition-all duration-200 hover:bg-neutral-100 hover:text-neutral-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Type toggle */}
          <div className="mt-3">
            <Tabs
              tabs={typeTabs}
              value={type}
              onChange={(v) => setType(v as 'person' | 'company')}
              variant="pills"
              fullWidth
            />
          </div>
        </div>

        <div className="p-4">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3">
              <Typography variant="bodySm" className="text-red-600">{error}</Typography>
            </div>
          )}

          {isPerson ? (
            <form onSubmit={personForm.handleSubmit(handlePersonSubmit)} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={t('fields.firstName')}
                  {...personForm.register('firstName')}
                  error={personForm.formState.errors.firstName?.message}
                  required
                />
                <Input
                  label={t('fields.lastName')}
                  {...personForm.register('lastName')}
                />
              </div>
              <Input
                label={t('fields.email')}
                type="email"
                leftIcon={<Mail className="h-4 w-4" />}
                {...personForm.register('email')}
                error={personForm.formState.errors.email?.message}
                required
              />
              <Input
                label={t('fields.title')}
                leftIcon={<Briefcase className="h-4 w-4" />}
                {...personForm.register('title')}
              />
              <Input
                label={t('fields.phone')}
                type="tel"
                leftIcon={<Phone className="h-4 w-4" />}
                {...personForm.register('phone')}
              />
              <Input
                label={t('fields.company')}
                leftIcon={<Building2 className="h-4 w-4" />}
                {...personForm.register('companyName')}
              />
              <div>
                <Typography variant="label" as="label" htmlFor="personNotes" className="mb-1.5 flex items-center gap-1.5">
                  <StickyNote className="h-3.5 w-3.5 text-neutral-400" />
                  {t('fields.notes')}
                </Typography>
                <textarea
                  id="personNotes"
                  rows={2}
                  className="w-full rounded-lg border-2 border-neutral-300 px-3 py-2 text-sm placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:ring-offset-2"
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
              <Input
                label={t('fields.name')}
                leftIcon={<Building2 className="h-4 w-4" />}
                {...companyForm.register('name')}
                error={companyForm.formState.errors.name?.message}
                required
              />
              <Input
                label={t('fields.domain')}
                leftIcon={<Globe className="h-4 w-4" />}
                {...companyForm.register('domain')}
                placeholder="acme.com"
              />
              <Input
                label={t('fields.website')}
                type="url"
                leftIcon={<Globe className="h-4 w-4" />}
                {...companyForm.register('website')}
                placeholder="https://acme.com"
                error={companyForm.formState.errors.website?.message}
              />
              <Input
                label={t('fields.industry')}
                {...companyForm.register('industry')}
              />
              <div>
                <Typography variant="label" as="label" htmlFor="companyNotes" className="mb-1.5 flex items-center gap-1.5">
                  <StickyNote className="h-3.5 w-3.5 text-neutral-400" />
                  {t('fields.notes')}
                </Typography>
                <textarea
                  id="companyNotes"
                  rows={2}
                  className="w-full rounded-lg border-2 border-neutral-300 px-3 py-2 text-sm placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:ring-offset-2"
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
