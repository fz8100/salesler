'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Check, FileText, RefreshCw } from 'lucide-react';

import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Badge from '@/components/Badge';
import ResponsiveDialog from '@/components/ResponsiveDialog';
import { useListTemplatesQuery, useCreateFromTemplateMutation } from '@/store/api/proposalsApi';
import type { ProposalTemplate } from '@/store/api/proposalsApi';

interface TemplatePickerProps {
  open: boolean;
  onClose: () => void;
}

type TemplateType = 'service' | 'project' | 'retainer';

const BADGE_COLORS: Record<TemplateType, 'primary' | 'info' | 'warning'> = {
  service: 'primary',
  project: 'info',
  retainer: 'warning',
};

const TEMPLATE_LABELS: Record<TemplateType, string> = {
  service: 'Service',
  project: 'Project',
  retainer: 'Retainer',
};

export default function TemplatePicker({ open, onClose }: TemplatePickerProps) {
  const t = useTranslations('proposals');
  const router = useRouter();

  const { data: templates, isLoading, isError, refetch } = useListTemplatesQuery(undefined, { skip: !open });
  const [createFromTemplate, { isLoading: isCreating }] = useCreateFromTemplateMutation();

  const [selectedTemplate, setSelectedTemplate] = useState<ProposalTemplate | null>(null);
  const [selectedForForm, setSelectedForForm] = useState<ProposalTemplate | null>(null);
  const [title, setTitle] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [dealName, setDealName] = useState('');

  const handleSelectTemplate = (template: ProposalTemplate) => {
    setSelectedTemplate(template);
    setSelectedForForm(null);
    setTitle(template.name);
  };

  const handlePickForForm = () => {
    if (!selectedTemplate) return;
    setSelectedForForm(selectedTemplate);
  };

  const handleCreate = async () => {
    if (!selectedForForm) return;
    try {
      const result = await createFromTemplate({
        templateId: selectedForForm.templateId,
        title,
        contactName: contactName || undefined,
        contactEmail: contactEmail || undefined,
        pricing: {
          mode: 'itemized',
          lineItems: [{ description: 'Service', quantity: 1, unitPriceCents: 0, totalCents: 0 }],
          totalCents: 0,
        },
      }).unwrap();
      toast.success(t('templatePicker.created'));
      onClose();
      router.push(`/proposals/${result.proposalId}`);
    } catch {
      toast.error(t('templatePicker.error'));
    }
  };

  const handleClose = () => {
    setSelectedTemplate(null);
    setSelectedForForm(null);
    setTitle('');
    setContactName('');
    setContactEmail('');
    setDealName('');
    onClose();
  };

  const templateList = (templates ?? []) as ProposalTemplate[];

  return (
    <ResponsiveDialog open={open} onClose={handleClose} maxWidth="max-w-2xl" ariaLabel={t('templatePicker.title')}>
      <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
        <div>
          <Typography variant="h3">{t('templatePicker.title')}</Typography>
          {!selectedForForm && !selectedTemplate && (
            <Typography variant="bodySm" className="text-neutral-500">{t('templatePicker.subtitle')}</Typography>
          )}
        </div>
        <button onClick={handleClose} className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-600 transition-colors" aria-label="Close">
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>

      <div className="p-6">
        {/* Loading state */}
        {isLoading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="animate-shimmer rounded-xl border border-neutral-100 bg-neutral-50 p-5">
                <div className="mb-3 h-5 w-2/3 rounded bg-neutral-200" />
                <div className="mb-3 h-4 w-full rounded bg-neutral-200" />
                <div className="mb-2 h-4 w-1/2 rounded bg-neutral-200" />
                <div className="h-8 w-full rounded-lg bg-neutral-200" />
              </div>
            ))}
          </div>
        )}

        {/* Error state */}
        {isError && !isLoading && (
          <div className="flex flex-col items-center py-12 text-center">
            <Typography variant="bodySm" className="mb-4 text-red-600">{t('templatePicker.error')}</Typography>
            <Button variant="outline" size="sm" iconLeft={<RefreshCw className="h-4 w-4" />} onClick={() => refetch()}>
              {t('new.generating.tryAgain')}
            </Button>
          </div>
        )}

        {/* Empty state */}
        {!isLoading && !isError && templateList.length === 0 && (
          <div className="flex flex-col items-center py-12 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-neutral-100">
              <FileText className="h-7 w-7 text-neutral-400" />
            </div>
            <Typography variant="h4" className="mb-2">{t('templatePicker.noTemplates')}</Typography>
            <Typography variant="bodySm" className="text-neutral-500">{t('templatePicker.noTemplatesFree')}</Typography>
          </div>
        )}

        {/* Template grid */}
        {!isLoading && !isError && templateList.length > 0 && !selectedForForm && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {templateList.map((tmpl) => {
                const baseType = tmpl.baseTemplate as TemplateType;
                const isSelected = selectedTemplate?.templateId === tmpl.templateId;
                return (
                  <button
                    key={tmpl.templateId}
                    type="button"
                    onClick={() => handleSelectTemplate(tmpl)}
                    className={`rounded-xl border-2 p-5 text-left transition-all duration-200 ${
                      isSelected ? 'border-primary-400 bg-primary-50' : 'border-neutral-200 hover:border-primary-300 hover:bg-primary-50/50'
                    }`}
                  >
                    <Typography variant="h5" className="mb-1">{tmpl.name}</Typography>
                    {tmpl.description && (
                      <Typography variant="bodyXs" className="mb-3 text-neutral-500">{tmpl.description}</Typography>
                    )}
                    <div className="mb-3 flex items-center gap-2">
                      <Badge variant={BADGE_COLORS[baseType] ?? 'default'} size="sm">{TEMPLATE_LABELS[baseType] ?? baseType}</Badge>
                      {tmpl.sections && tmpl.sections.length > 0 && (
                        <Typography variant="caption">{t('templatePicker.sections', { count: tmpl.sections.length })}</Typography>
                      )}
                    </div>
                    <div onClick={(e) => { e.stopPropagation(); handleSelectTemplate(tmpl); }}>
                      <Button size="sm" variant="secondary" className="w-full" onClick={() => { setSelectedTemplate(tmpl); }}>
                        {t('templatePicker.createProposal')}
                      </Button>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Preview section */}
            {selectedTemplate && (
              <div className="mt-6 rounded-xl border-2 border-primary-200 bg-primary-50/50 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <Typography variant="h4" className="mb-1">{selectedTemplate.name}</Typography>
                    {selectedTemplate.description && (
                      <Typography variant="bodySm" className="text-neutral-500">{selectedTemplate.description}</Typography>
                    )}
                  </div>
                </div>
                {selectedTemplate.sections && selectedTemplate.sections.length > 0 && (
                  <div className="mb-4 space-y-2">
                    {selectedTemplate.sections.map((section, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-100">
                          <Check className="h-3 w-3 text-primary-600" />
                        </div>
                        <Typography variant="bodySm">{section.title}</Typography>
                      </div>
                    ))}
                  </div>
                )}
                <Button className="w-full" onClick={handlePickForForm}>
                  {t('templatePicker.selectTemplate')}
                </Button>
              </div>
            )}
          </>
        )}

        {/* Quick Context Form */}
        {selectedForForm && (
          <div className="space-y-5">
            <Typography variant="h4" className="mb-1">{selectedForForm.name}</Typography>
            <Input
              label={t('templatePicker.titleLabel')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Input
              label={t('templatePicker.contactLabel')}
              placeholder={t('templatePicker.contactPlaceholder')}
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
            />
            <Input
              label={t('templatePicker.contactEmailLabel')}
              placeholder={t('templatePicker.contactEmailPlaceholder')}
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
            />
            <Input
              label={t('templatePicker.dealLabel')}
              placeholder={t('templatePicker.dealPlaceholder')}
              value={dealName}
              onChange={(e) => setDealName(e.target.value)}
            />
            <div className="flex gap-3 pt-2">
              <Button variant="ghost" onClick={() => setSelectedForForm(null)}>
                {t('new.back')}
              </Button>
              <Button
                className="flex-1"
                loading={isCreating}
                disabled={!title.trim()}
                onClick={handleCreate}
              >
                {isCreating ? t('templatePicker.creating') : t('templatePicker.createButton')}
              </Button>
            </div>
          </div>
        )}
      </div>
    </ResponsiveDialog>
  );
}
