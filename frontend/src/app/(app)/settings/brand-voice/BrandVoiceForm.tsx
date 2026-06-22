'use client';

import { useState, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { AlertCircle, CheckCircle } from 'lucide-react';
import {
  useUpdateBrandVoiceMutation,
  usePreviewBrandVoiceMutation,
  useResetBrandVoiceMutation,
} from '@/store/api/settingsApi';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';
import Input from '@/components/Input';

const TONES = ['professional', 'friendly', 'casual', 'formal', 'custom'] as const;
const INDUSTRIES = ['software', 'consulting', 'agency', 'coaching', 'realEstate', 'other'] as const;
const PREVIEW_CONTEXTS = ['email', 'proposal', 'reminder'] as const;

interface BrandVoiceData {
  tone: string;
  description?: string;
  samples: [string, string, string];
  industry?: string;
  customerType?: string;
  lastUpdatedAt: string;
}

interface Props {
  voice: BrandVoiceData | null;
  onUpdate: (voice: BrandVoiceData) => void;
}

export default function BrandVoiceForm({ voice, onUpdate }: Props) {
  const t = useTranslations('settings.brandVoice');
  const tCommon = useTranslations('common.actions');

  const [tone, setTone] = useState(voice?.tone ?? 'professional');
  const [description, setDescription] = useState(voice?.description ?? '');
  const [samples, setSamples] = useState<[string, string, string]>(voice?.samples ?? ['', '', '']);
  const [industry, setIndustry] = useState(voice?.industry ?? '');
  const [customerType, setCustomerType] = useState(voice?.customerType ?? '');

  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState('');
  const [previewContext, setPreviewContext] = useState<string>('email');
  const [error, setError] = useState('');
  const [confirmAction, setConfirmAction] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [updateBrandVoice, { isLoading: saving }] = useUpdateBrandVoiceMutation();
  const [previewBrandVoice, { isLoading: previewing }] = usePreviewBrandVoiceMutation();
  const [resetBrandVoice] = useResetBrandVoiceMutation();

  const save = useCallback(async (fields: Partial<BrandVoiceData>) => {
    setSaved(false);
    setError('');
    try {
      const res = await updateBrandVoice(fields as never).unwrap();
      onUpdate(res.brandVoice as unknown as BrandVoiceData);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError(t('errors.generic'));
    }
  }, [updateBrandVoice, onUpdate, t]);

  const debouncedSave = useCallback((fields: Partial<BrandVoiceData>) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => save(fields), 1000);
  }, [save]);

  const handleToneChange = (newTone: string) => {
    setTone(newTone);
    // Tone change is immediate (click action), save directly
    debouncedSave({ tone: newTone });
  };

  const handleDescriptionBlur = () => {
    debouncedSave({ description });
  };

  const handleSampleBlur = () => {
    debouncedSave({ samples });
  };

  const handleIndustryChange = (value: string) => {
    setIndustry(value);
    // Select change is immediate (single action), save directly
    debouncedSave({ industry: value });
  };

  const handleCustomerTypeBlur = () => {
    debouncedSave({ customerType });
  };

  const handlePreview = async () => {
    setPreview('');
    try {
      const res = await previewBrandVoice({ context: previewContext }).unwrap();
      setPreview(res.preview);
    } catch {
      setError(t('errors.generic'));
    }
  };

  const handleResetClick = () => {
    setConfirmAction('reset');
  };

  const handleResetConfirm = async () => {
    setConfirmAction(null);
    try {
      const res = await resetBrandVoice().unwrap();
      const v = res.brandVoice;
      onUpdate(v as unknown as BrandVoiceData);
      setTone(v.tone);
      setDescription(v.description ?? '');
      setSamples(v.samples);
      setIndustry(v.industry ?? '');
      setCustomerType(v.customerType ?? '');
      setPreview('');
    } catch {
      setError(t('errors.generic'));
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border-2 border-red-200 bg-red-50 p-3">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
          <Typography variant="bodySm" className="text-red-600">{error}</Typography>
        </div>
      )}

      {/* Tone Selector */}
      <Card className="space-y-3 rounded-xl p-6">
        <Typography variant="label">{t('toneLabel')}</Typography>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TONES.map((toneOption) => (
            <button
              key={toneOption}
              onClick={() => handleToneChange(toneOption)}
              className={`rounded-xl border-2 px-3 py-2 text-left text-sm transition-all duration-200 active:scale-95 ${
                tone === toneOption
                  ? 'border-primary-500 bg-primary-50 text-primary-700'
                  : 'border-neutral-200 text-neutral-700 hover:border-neutral-300 hover:bg-neutral-50'
              }`}
            >
              <Typography variant="label" as="span">
                {t(`tones.${toneOption}`)}
              </Typography>
              <Typography variant="caption" className="mt-0.5 block text-neutral-500">
                {t(`toneDescriptions.${toneOption}`)}
              </Typography>
            </button>
          ))}
        </div>
      </Card>

      {/* Description */}
      <Card className="space-y-2 rounded-xl p-6">
        <Typography variant="label">{t('descriptionLabel')}</Typography>
        <textarea
          value={description}
          onChange={(e) => { if (e.target.value.length <= 500) setDescription(e.target.value); }}
          onBlur={handleDescriptionBlur}
          placeholder={t('descriptionPlaceholder')}
          rows={3}
          aria-label={t('descriptionLabel')}
          className="w-full rounded-lg border-2 border-neutral-200 px-3 py-2 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
        />
        <Typography variant="caption" className="text-neutral-400">
          {t('descriptionHint', { count: description.length })}
        </Typography>
      </Card>

      {/* Sample Writing */}
      <Card className="space-y-4 rounded-xl p-6">
        <div>
          <Typography variant="label">{t('samplesLabel')}</Typography>
          <Typography variant="caption" className="mt-1 block text-neutral-500">
            {t('samplesDescription')}
          </Typography>
        </div>
        {samples.map((sample, i) => (
          <div key={i} className="space-y-1">
            <textarea
              value={sample}
              onChange={(e) => {
                if (e.target.value.length <= 2000) {
                  const updated = [...samples] as [string, string, string];
                  updated[i] = e.target.value;
                  setSamples(updated);
                }
              }}
              onBlur={handleSampleBlur}
              placeholder={t('samplePlaceholder')}
              rows={4}
              aria-label={`${t('samplesLabel')} ${i + 1}`}
              className="w-full rounded-lg border-2 border-neutral-200 px-3 py-2 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
            />
            <Typography variant="caption" className="text-neutral-400">
              {t('sampleHint', { count: sample.length })}
            </Typography>
          </div>
        ))}
      </Card>

      {/* Industry & Customer Type */}
      <Card className="space-y-4 rounded-xl p-6">
        <div>
          <Typography variant="label">{t('industryLabel')}</Typography>
          <select
            value={industry}
            onChange={(e) => handleIndustryChange(e.target.value)}
            aria-label={t('industryLabel')}
            className="mt-1 w-full rounded-lg border-2 border-neutral-200 px-3 py-2 text-sm transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
          >
            <option value="">{t('industryPlaceholder')}</option>
            {INDUSTRIES.map((ind) => (
              <option key={ind} value={ind}>{t(`industries.${ind}`)}</option>
            ))}
          </select>
        </div>
        <div>
          <Input
            label={t('customerTypeLabel')}
            value={customerType}
            onChange={(e) => setCustomerType(e.target.value)}
            onBlur={handleCustomerTypeBlur}
            placeholder={t('customerTypePlaceholder')}
          />
        </div>
      </Card>

      {/* Preview */}
      <Card className="space-y-3 rounded-xl p-6">
        <div className="flex items-center justify-between">
          <Typography variant="label">{t('previewLabel')}</Typography>
          <div className="flex items-center gap-2">
            <select
              value={previewContext}
              onChange={(e) => setPreviewContext(e.target.value)}
              aria-label={t('previewLabel')}
              className="rounded-lg border-2 border-neutral-200 px-2 py-1 text-xs transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
            >
              {PREVIEW_CONTEXTS.map((ctx) => (
                <option key={ctx} value={ctx}>{t(`previewContext.${ctx}`)}</option>
              ))}
            </select>
            <Button variant="ghost" size="sm" onClick={handlePreview} loading={previewing} className="active:scale-95 transition-all duration-200">
              {t('previewButton')}
            </Button>
          </div>
        </div>
        {preview && (
          <div className="rounded-xl bg-neutral-50 p-4">
            <Typography variant="bodySm" className="whitespace-pre-wrap text-neutral-700">
              {preview}
            </Typography>
          </div>
        )}
      </Card>

      {/* L-13: Inline reset confirmation */}
      {confirmAction === 'reset' && (
        <div className="flex items-center gap-3 rounded-xl border-2 border-amber-200 bg-amber-50 p-3">
          <Typography variant="bodySm" className="text-amber-700">
            {t('resetConfirm')}
          </Typography>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setConfirmAction(null)}>
              {tCommon('cancel')}
            </Button>
            <Button variant="danger" size="sm" onClick={handleResetConfirm}>
              {t('resetButton')}
            </Button>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={handleResetClick} className="active:scale-95 transition-all duration-200">
          {t('resetButton')}
        </Button>
        <div className="flex items-center gap-3">
          {saved && (
            <div className="flex items-center gap-1">
              <CheckCircle className="h-3.5 w-3.5 text-primary-500" />
              <Typography variant="caption" className="text-primary-600">
                {t('saved')}
              </Typography>
            </div>
          )}
          {saving && (
            <Typography variant="caption" className="text-neutral-400">
              {tCommon('saving')}
            </Typography>
          )}
        </div>
      </div>
    </div>
  );
}
