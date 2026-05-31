'use client';

import { useState, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Card from '@/components/Card';

const TONES = ['professional', 'friendly', 'casual', 'formal', 'custom'] as const;
const INDUSTRIES = ['software', 'consulting', 'agency', 'coaching', 'realEstate', 'other'] as const;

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

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [preview, setPreview] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(async (fields: Partial<BrandVoiceData>) => {
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const res = await apiClient.patch<{ brandVoice: BrandVoiceData }>('/workspaces/brand-voice', fields);
      onUpdate(res.brandVoice);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError(t('errors.generic'));
    } finally {
      setSaving(false);
    }
  }, [onUpdate, t]);

  const debouncedSave = useCallback((fields: Partial<BrandVoiceData>) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => save(fields), 1000);
  }, [save]);

  const handleToneChange = (newTone: string) => {
    setTone(newTone);
    debouncedSave({ tone: newTone });
  };

  const handleDescriptionChange = (value: string) => {
    if (value.length > 500) return;
    setDescription(value);
    debouncedSave({ description: value });
  };

  const handleSampleChange = (index: number, value: string) => {
    if (value.length > 2000) return;
    const updated: [string, string, string] = [...samples] as [string, string, string];
    updated[index] = value;
    setSamples(updated);
    debouncedSave({ samples: updated });
  };

  const handleIndustryChange = (value: string) => {
    setIndustry(value);
    debouncedSave({ industry: value });
  };

  const handleCustomerTypeChange = (value: string) => {
    setCustomerType(value);
    debouncedSave({ customerType: value });
  };

  const handlePreview = async () => {
    setPreviewing(true);
    setPreview('');
    try {
      const res = await apiClient.post<{ preview: string }>('/workspaces/brand-voice/preview', {
        context: 'email',
      });
      setPreview(res.preview);
    } catch {
      setError(t('errors.generic'));
    } finally {
      setPreviewing(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm(t('resetConfirm'))) return;
    try {
      const res = await apiClient.post<{ brandVoice: BrandVoiceData }>('/workspaces/brand-voice/reset');
      const v = res.brandVoice;
      onUpdate(v);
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
        <div role="alert" className="rounded border border-red-200 bg-red-50 p-3">
          <Typography variant="bodySm" className="text-red-600">{error}</Typography>
        </div>
      )}

      {/* Tone Selector */}
      <Card className="space-y-3 p-6">
        <Typography variant="label">{t('toneLabel')}</Typography>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TONES.map((toneOption) => (
            <button
              key={toneOption}
              onClick={() => handleToneChange(toneOption)}
              className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                tone === toneOption
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <span className="font-medium">{t(`tones.${toneOption}`)}</span>
              <Typography variant="caption" className="mt-0.5 block text-slate-500">
                {t(`toneDescriptions.${toneOption}`)}
              </Typography>
            </button>
          ))}
        </div>
      </Card>

      {/* Description */}
      <Card className="space-y-2 p-6">
        <Typography variant="label">{t('descriptionLabel')}</Typography>
        <textarea
          value={description}
          onChange={(e) => handleDescriptionChange(e.target.value)}
          placeholder={t('descriptionPlaceholder')}
          rows={3}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <Typography variant="caption" className="text-slate-400">
          {t('descriptionHint', { count: description.length })}
        </Typography>
      </Card>

      {/* Sample Writing */}
      <Card className="space-y-4 p-6">
        <div>
          <Typography variant="label">{t('samplesLabel')}</Typography>
          <Typography variant="caption" className="mt-1 block text-slate-500">
            {t('samplesDescription')}
          </Typography>
        </div>
        {samples.map((sample, i) => (
          <div key={i} className="space-y-1">
            <textarea
              value={sample}
              onChange={(e) => handleSampleChange(i, e.target.value)}
              placeholder={t('samplePlaceholder')}
              rows={4}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
            <Typography variant="caption" className="text-slate-400">
              {t('sampleHint', { count: sample.length })}
            </Typography>
          </div>
        ))}
      </Card>

      {/* Industry & Customer Type */}
      <Card className="space-y-4 p-6">
        <div>
          <Typography variant="label">{t('industryLabel')}</Typography>
          <select
            value={industry}
            onChange={(e) => handleIndustryChange(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="">{t('industryPlaceholder')}</option>
            {INDUSTRIES.map((ind) => (
              <option key={ind} value={ind}>{t(`industries.${ind}`)}</option>
            ))}
          </select>
        </div>
        <div>
          <Typography variant="label">{t('customerTypeLabel')}</Typography>
          <input
            type="text"
            value={customerType}
            onChange={(e) => handleCustomerTypeChange(e.target.value)}
            placeholder={t('customerTypePlaceholder')}
            className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </Card>

      {/* Preview */}
      <Card className="space-y-3 p-6">
        <div className="flex items-center justify-between">
          <Typography variant="label">{t('previewLabel')}</Typography>
          <Button variant="ghost" size="sm" onClick={handlePreview} loading={previewing}>
            {t('previewButton')}
          </Button>
        </div>
        {preview && (
          <div className="rounded-lg bg-slate-50 p-4">
            <Typography variant="bodySm" className="whitespace-pre-wrap text-slate-700">
              {preview}
            </Typography>
          </div>
        )}
      </Card>

      {/* Actions */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={handleReset}>
          {t('resetButton')}
        </Button>
        <div className="flex items-center gap-3">
          {saved && (
            <Typography variant="caption" className="text-green-600">
              {t('saved')}
            </Typography>
          )}
          {saving && (
            <Typography variant="caption" className="text-slate-400">
              {tCommon('saving')}
            </Typography>
          )}
        </div>
      </div>
    </div>
  );
}
