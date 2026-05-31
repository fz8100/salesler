'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import { useRealtime } from '@/hooks/useRealtime';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import Card from '@/components/Card';
import { cn } from '@/lib/cn';

// ---- Types ----

type Step = 1 | 2 | 3;

interface PricingLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
}

interface WizardState {
  // Step 1
  title: string;
  template: 'service' | 'project' | 'retainer' | '';
  contactId: string;
  contactName: string;
  contactEmail: string;
  dealId: string;
  dealName: string;
  // Step 2
  brief: string;
  tone: 'professional' | 'friendly' | 'direct' | 'detailed';
  pricingMode: 'itemized' | 'fixed' | 'hourly';
  lineItems: PricingLineItem[];
  fixedPriceCents: number;
  hourlyRateCents: number;
  estimatedHours: number;
  // Step 3
  proposalId: string;
  generationStatus: 'idle' | 'generating' | 'done' | 'error';
  generationStep: string;
  generationError: string;
  generationPercent: number;
}

interface ContactResult {
  contactId: string;
  name: string;
  email: string;
}

// ---- Helpers ----

function formatUSD(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

function parseDollars(value: string): number {
  const num = parseFloat(value.replace(/[^0-9.]/g, ''));
  return isNaN(num) ? 0 : Math.round(num * 100);
}

function calcLineTotal(qty: number, unitCents: number): number {
  return Math.round(qty * unitCents);
}

function calcTotalCents(state: WizardState): number {
  if (state.pricingMode === 'itemized') {
    return state.lineItems.reduce((sum, item) => sum + item.totalCents, 0);
  }
  if (state.pricingMode === 'fixed') {
    return state.fixedPriceCents;
  }
  if (state.pricingMode === 'hourly') {
    return Math.round(state.hourlyRateCents * state.estimatedHours);
  }
  return 0;
}

// ---- Step Indicator ----

function StepIndicator({
  step,
  t,
}: {
  step: Step;
  t: (key: string) => string;
}) {
  const steps: { num: Step; labelKey: string }[] = [
    { num: 1, labelKey: 'new.step1' },
    { num: 2, labelKey: 'new.step2' },
    { num: 3, labelKey: 'new.step3' },
  ];

  return (
    <div className="mb-8 flex items-center justify-center gap-0">
      {steps.map(({ num, labelKey }, idx) => (
        <div key={num} className="flex items-center">
          <div className="flex flex-col items-center">
            <div
              className={cn(
                'flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition-colors',
                step === num
                  ? 'bg-accent-500 text-white'
                  : step > num
                  ? 'bg-accent-100 text-accent-600'
                  : 'bg-slate-100 text-slate-400',
              )}
            >
              {step > num ? (
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
                </svg>
              ) : (
                num
              )}
            </div>
            <Typography
              variant="bodyXs"
              className={cn(
                'mt-1',
                step === num ? 'font-medium text-accent-600' : 'text-slate-400',
              )}
            >
              {t(labelKey)}
            </Typography>
          </div>
          {idx < steps.length - 1 && (
            <div
              className={cn(
                'mx-2 mb-5 h-px w-16 transition-colors',
                step > num ? 'bg-accent-300' : 'bg-slate-200',
              )}
            />
          )}
        </div>
      ))}
    </div>
  );
}

// ---- Step 1: Context ----

function Step1({
  state,
  onChange,
  onContinue,
  t,
}: {
  state: WizardState;
  onChange: (patch: Partial<WizardState>) => void;
  onContinue: () => void;
  t: (key: string) => string;
}) {
  const [contactSearch, setContactSearch] = useState(state.contactName);
  const [contactResults, setContactResults] = useState<ContactResult[]>([]);
  const [contactDropOpen, setContactDropOpen] = useState(false);
  const [suggestingTitle, setSuggestingTitle] = useState(false);
  const contactDebounce = useRef<ReturnType<typeof setTimeout>>(null);
  const contactRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (contactRef.current && !contactRef.current.contains(e.target as Node)) {
        setContactDropOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const handleContactSearch = (value: string) => {
    setContactSearch(value);
    onChange({ contactName: value, contactId: '', contactEmail: '' });
    if (contactDebounce.current) clearTimeout(contactDebounce.current);
    if (!value.trim()) {
      setContactResults([]);
      setContactDropOpen(false);
      return;
    }
    contactDebounce.current = setTimeout(async () => {
      try {
        const res = await apiClient.get<{ contacts: ContactResult[] }>(`/contacts?q=${encodeURIComponent(value)}&limit=5`);
        setContactResults(res.contacts);
        setContactDropOpen(res.contacts.length > 0);
      } catch {
        // ignore
      }
    }, 250);
  };

  const selectContact = (c: ContactResult) => {
    onChange({ contactId: c.contactId, contactName: c.name, contactEmail: c.email });
    setContactSearch(c.name);
    setContactDropOpen(false);
  };

  const handleSuggestTitle = async () => {
    if (!state.contactName && !state.template) return;
    setSuggestingTitle(true);
    try {
      const res = await apiClient.post<{ suggestions: string[] }>('/proposals/suggest-title', {
        contactName: state.contactName,
        template: state.template,
      });
      if (res.suggestions && res.suggestions.length > 0) {
        onChange({ title: res.suggestions[0] });
      }
    } catch {
      // ignore
    } finally {
      setSuggestingTitle(false);
    }
  };

  const templates: { key: 'service' | 'project' | 'retainer'; labelKey: string; descKey: string }[] = [
    { key: 'service', labelKey: 'new.templates.service', descKey: 'new.templates.serviceDesc' },
    { key: 'project', labelKey: 'new.templates.project', descKey: 'new.templates.projectDesc' },
    { key: 'retainer', labelKey: 'new.templates.retainer', descKey: 'new.templates.retainerDesc' },
  ];

  const canContinue = state.title.trim().length > 0 && state.template !== '';

  return (
    <div>
      <Typography variant="h2" className="mb-6">
        {t('new.whoFor')}
      </Typography>

      {/* Contact search */}
      <div className="mb-4" ref={contactRef}>
        <Typography variant="label" as="label" className="mb-1.5 block">
          {t('new.contactPlaceholder')}
        </Typography>
        <div className="relative">
          <Input
            placeholder={t('new.contactPlaceholder')}
            value={contactSearch}
            onChange={(e) => handleContactSearch(e.target.value)}
            onFocus={() => {
              if (contactResults.length > 0) setContactDropOpen(true);
            }}
          />
          {contactDropOpen && contactResults.length > 0 && (
            <div className="absolute left-0 right-0 top-11 z-20 rounded-lg border border-slate-200 bg-white shadow-lg">
              {contactResults.map((c) => (
                <button
                  key={c.contactId}
                  className="flex w-full flex-col px-3 py-2 text-left hover:bg-slate-50"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => selectContact(c)}
                >
                  <Typography variant="bodySm" className="font-medium">
                    {c.name}
                  </Typography>
                  <Typography variant="bodyXs" className="text-slate-500">
                    {c.email}
                  </Typography>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Title */}
      <div className="mb-4">
        <Typography variant="label" as="label" className="mb-1.5 block">
          {t('new.titleLabel')}
        </Typography>
        <div className="flex gap-2">
          <Input
            placeholder={t('new.titlePlaceholder')}
            value={state.title}
            onChange={(e) => onChange({ title: e.target.value })}
            className="flex-1"
          />
          <Button
            variant="secondary"
            size="md"
            onClick={handleSuggestTitle}
            loading={suggestingTitle}
          >
            {t('new.suggestTitle')}
          </Button>
        </div>
      </div>

      {/* Template selection */}
      <div className="mb-8">
        <Typography variant="label" as="label" className="mb-3 block">
          {t('new.templateLabel')}
        </Typography>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {templates.map(({ key, labelKey, descKey }) => (
            <button
              key={key}
              onClick={() => onChange({ template: key })}
              className={cn(
                'rounded-lg border-2 p-4 text-left transition-all',
                state.template === key
                  ? 'border-accent-500 bg-accent-50'
                  : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50',
              )}
            >
              <Typography variant="h5" className={cn('mb-1', state.template === key ? 'text-accent-700' : '')}>
                {t(labelKey)}
              </Typography>
              <Typography variant="bodyXs" className="text-slate-500">
                {t(descKey)}
              </Typography>
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <Button onClick={onContinue} disabled={!canContinue}>
          {t('new.continue')}
        </Button>
      </div>
    </div>
  );
}

// ---- Step 2: Brief ----

function Step2({
  state,
  onChange,
  onBack,
  onGenerate,
  t,
}: {
  state: WizardState;
  onChange: (patch: Partial<WizardState>) => void;
  onBack: () => void;
  onGenerate: () => void;
  t: (key: string) => string;
}) {
  const [fixedDollars, setFixedDollars] = useState(
    state.fixedPriceCents > 0 ? String(state.fixedPriceCents / 100) : '',
  );
  const [rateDollars, setRateDollars] = useState(
    state.hourlyRateCents > 0 ? String(state.hourlyRateCents / 100) : '',
  );

  const tones: { key: WizardState['tone']; labelKey: string }[] = [
    { key: 'professional', labelKey: 'new.tones.professional' },
    { key: 'friendly', labelKey: 'new.tones.friendly' },
    { key: 'direct', labelKey: 'new.tones.direct' },
    { key: 'detailed', labelKey: 'new.tones.detailed' },
  ];

  const pricingModes: { key: WizardState['pricingMode']; labelKey: string }[] = [
    { key: 'itemized', labelKey: 'new.pricingMode.itemized' },
    { key: 'fixed', labelKey: 'new.pricingMode.fixed' },
    { key: 'hourly', labelKey: 'new.pricingMode.hourly' },
  ];

  const addLineItem = () => {
    const newItem: PricingLineItem = {
      id: crypto.randomUUID(),
      description: '',
      quantity: 1,
      unitPriceCents: 0,
      totalCents: 0,
    };
    onChange({ lineItems: [...state.lineItems, newItem] });
  };

  const updateLineItem = (id: string, patch: Partial<PricingLineItem>) => {
    onChange({
      lineItems: state.lineItems.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, ...patch };
        updated.totalCents = calcLineTotal(updated.quantity, updated.unitPriceCents);
        return updated;
      }),
    });
  };

  const removeLineItem = (id: string) => {
    onChange({ lineItems: state.lineItems.filter((item) => item.id !== id) });
  };

  const totalCents = calcTotalCents(state);
  const canGenerate = state.brief.trim().length >= 20;

  return (
    <div>
      <Typography variant="h2" className="mb-6">
        {t('new.whatProposing')}
      </Typography>

      {/* Brief textarea */}
      <div className="mb-5">
        <div className="mb-1.5 flex items-center justify-between">
          <Typography variant="label" as="label">
            {t('new.briefLabel')}
          </Typography>
          <Typography variant="bodyXs" className="text-slate-400">
            {state.brief.length} {t('new.briefHint')}
          </Typography>
        </div>
        <textarea
          rows={10}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-500/20"
          placeholder={t('new.briefPlaceholder')}
          value={state.brief}
          onChange={(e) => onChange({ brief: e.target.value })}
        />
      </div>

      {/* Tone */}
      <div className="mb-5">
        <Typography variant="label" as="label" className="mb-2 block">
          {t('new.tone')}
        </Typography>
        <div className="flex flex-wrap gap-2">
          {tones.map(({ key, labelKey }) => (
            <button
              key={key}
              onClick={() => onChange({ tone: key })}
              className={cn(
                'rounded-lg border px-4 py-2 text-sm font-medium transition-colors',
                state.tone === key
                  ? 'border-accent-500 bg-accent-50 text-accent-700'
                  : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50',
              )}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>
      </div>

      {/* Pricing */}
      <div className="mb-8">
        <Typography variant="label" as="label" className="mb-2 block">
          {t('new.pricing')}
        </Typography>

        {/* Pricing mode toggle */}
        <div className="mb-4 flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {pricingModes.map(({ key, labelKey }) => (
            <button
              key={key}
              onClick={() => onChange({ pricingMode: key })}
              className={cn(
                'flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                state.pricingMode === key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>

        {/* Itemized */}
        {state.pricingMode === 'itemized' && (
          <div>
            {state.lineItems.length > 0 && (
              <div className="mb-3 overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 text-left">
                      <th className="px-3 py-2 font-medium text-slate-600">{t('new.lineItem.description')}</th>
                      <th className="w-16 px-3 py-2 font-medium text-slate-600">{t('new.lineItem.quantity')}</th>
                      <th className="w-28 px-3 py-2 font-medium text-slate-600">{t('new.lineItem.unitPrice')}</th>
                      <th className="w-24 px-3 py-2 font-medium text-slate-600">{t('new.lineItem.total')}</th>
                      <th className="w-10 px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {state.lineItems.map((item) => (
                      <tr key={item.id} className="border-b border-slate-50">
                        <td className="px-3 py-2">
                          <input
                            className="w-full border-none bg-transparent text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
                            placeholder={t('new.lineItem.description')}
                            value={item.description}
                            onChange={(e) => updateLineItem(item.id, { description: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={1}
                            className="w-full border-none bg-transparent text-sm text-slate-900 focus:outline-none"
                            value={item.quantity}
                            onChange={(e) => updateLineItem(item.id, { quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            className="w-full border-none bg-transparent text-sm text-slate-900 focus:outline-none"
                            value={item.unitPriceCents / 100}
                            onChange={(e) =>
                              updateLineItem(item.id, {
                                unitPriceCents: Math.round((parseFloat(e.target.value) || 0) * 100),
                              })
                            }
                          />
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {formatUSD(item.totalCents)}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            onClick={() => removeLineItem(item.id)}
                            className="flex h-6 w-6 items-center justify-center rounded hover:bg-red-50 hover:text-red-500"
                          >
                            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex items-center justify-between">
              <Button variant="ghost" size="sm" onClick={addLineItem}>
                + {t('new.addLineItem')}
              </Button>
              {state.lineItems.length > 0 && (
                <Typography variant="bodySm" className="font-medium">
                  {t('new.total')}: {formatUSD(totalCents)}
                </Typography>
              )}
            </div>
          </div>
        )}

        {/* Fixed price */}
        {state.pricingMode === 'fixed' && (
          <div>
            <Typography variant="label" as="label" className="mb-1.5 block">
              {t('new.fixedPrice')} (USD)
            </Typography>
            <Input
              type="number"
              min={0}
              step={0.01}
              placeholder="0.00"
              value={fixedDollars}
              onChange={(e) => {
                setFixedDollars(e.target.value);
                onChange({ fixedPriceCents: parseDollars(e.target.value) });
              }}
              className="max-w-xs"
            />
            {state.fixedPriceCents > 0 && (
              <Typography variant="bodySm" className="mt-2 font-medium">
                {t('new.total')}: {formatUSD(state.fixedPriceCents)}
              </Typography>
            )}
          </div>
        )}

        {/* Hourly */}
        {state.pricingMode === 'hourly' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('new.hourlyRate')} (USD)
              </Typography>
              <Input
                type="number"
                min={0}
                step={0.01}
                placeholder="0.00"
                value={rateDollars}
                onChange={(e) => {
                  setRateDollars(e.target.value);
                  onChange({ hourlyRateCents: parseDollars(e.target.value) });
                }}
              />
            </div>
            <div>
              <Typography variant="label" as="label" className="mb-1.5 block">
                {t('new.estimatedHours')}
              </Typography>
              <Input
                type="number"
                min={0}
                step={0.5}
                placeholder="0"
                value={state.estimatedHours || ''}
                onChange={(e) => onChange({ estimatedHours: parseFloat(e.target.value) || 0 })}
              />
            </div>
            {totalCents > 0 && (
              <div className="sm:col-span-2">
                <Typography variant="bodySm" className="font-medium">
                  {t('new.total')}: {formatUSD(totalCents)}
                </Typography>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-between">
        <Button variant="ghost" onClick={onBack}>
          {t('new.back')}
        </Button>
        <Button onClick={onGenerate} disabled={!canGenerate}>
          {t('new.generateButton')} ✨
        </Button>
      </div>
    </div>
  );
}

// ---- Step 3: Generating ----

const GENERATION_STEPS = [
  'new.generating.steps.analyzing',
  'new.generating.steps.drafting',
  'new.generating.steps.scope',
  'new.generating.steps.pricing',
  'new.generating.steps.polishing',
];

function Step3({
  state,
  onCancel,
  onTryAgain,
  t,
}: {
  state: WizardState;
  onCancel: () => void;
  onTryAgain: () => void;
  t: (key: string) => string;
}) {
  const [displayStep, setDisplayStep] = useState(0);

  useEffect(() => {
    if (state.generationStatus !== 'generating') return;
    const interval = setInterval(() => {
      setDisplayStep((prev) => (prev + 1) % GENERATION_STEPS.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [state.generationStatus]);

  if (state.generationStatus === 'error') {
    return (
      <div className="flex flex-col items-center py-16 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
          <svg className="h-8 w-8 text-red-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z" />
          </svg>
        </div>
        <Typography variant="h3" className="mb-2">
          {t('new.generating.error')}
        </Typography>
        <Typography variant="bodySm" className="mb-8 text-slate-500">
          {state.generationError || t('new.generating.errorDesc')}
        </Typography>
        <div className="flex gap-3">
          <Button variant="secondary" onClick={onCancel}>
            {t('new.generating.cancel')}
          </Button>
          <Button onClick={onTryAgain}>{t('new.generating.tryAgain')}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center py-16 text-center">
      {/* Spinner */}
      <div className="relative mb-8">
        <div className="h-20 w-20 animate-spin rounded-full border-4 border-slate-100 border-t-accent-500" />
        <div className="absolute inset-0 flex items-center justify-center">
          <svg className="h-8 w-8 text-accent-500" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />
          </svg>
        </div>
      </div>

      <Typography variant="h2" className="mb-3">
        {t('new.generating.title')}
      </Typography>

      <Typography variant="bodyMd" className="mb-2 min-h-[1.5rem] text-slate-600 transition-all">
        {state.generationStep || t(GENERATION_STEPS[displayStep])}
      </Typography>

      {state.generationPercent > 0 && (
        <div className="mb-4 w-64">
          <div className="h-1.5 w-full rounded-full bg-slate-100">
            <div
              className="h-1.5 rounded-full bg-accent-500 transition-all duration-500"
              style={{ width: `${state.generationPercent}%` }}
            />
          </div>
        </div>
      )}

      <Typography variant="bodyXs" className="mb-8 text-slate-400">
        {t('new.generating.estimatedTime')}
      </Typography>

      <Button variant="ghost" size="sm" onClick={onCancel}>
        {t('new.generating.cancel')}
      </Button>
    </div>
  );
}

// ---- Main Wizard ----

export default function NewProposalPage() {
  const t = useTranslations('proposals');
  const router = useRouter();
  const searchParams = useSearchParams();

  const [step, setStep] = useState<Step>(1);
  const [state, setState] = useState<WizardState>({
    title: '',
    template: (searchParams.get('template') as WizardState['template']) || '',
    contactId: searchParams.get('contactId') || '',
    contactName: '',
    contactEmail: '',
    dealId: searchParams.get('dealId') || '',
    dealName: '',
    brief: '',
    tone: 'professional',
    pricingMode: 'fixed',
    lineItems: [],
    fixedPriceCents: 0,
    hourlyRateCents: 0,
    estimatedHours: 0,
    proposalId: '',
    generationStatus: 'idle',
    generationStep: '',
    generationError: '',
    generationPercent: 0,
  });

  const pollRef = useRef<ReturnType<typeof setInterval>>(null);

  // Pre-fill deal/contact names from URL params (F7)
  useEffect(() => {
    const dealId = searchParams.get('dealId');
    const contactId = searchParams.get('contactId');

    if (dealId) {
      apiClient.get<{ deal: { name: string; contactName?: string; contactId?: string; contactEmail?: string } }>(`/deals/${dealId}`)
        .then(data => {
          setState(prev => ({
            ...prev,
            dealId,
            dealName: data.deal.name,
            contactId: data.deal.contactId ?? prev.contactId,
            contactName: data.deal.contactName ?? prev.contactName,
          }));
        })
        .catch(() => {});
    }

    if (contactId && !dealId) {
      apiClient.get<{ contactId: string; firstName: string; lastName?: string; email?: string }>(`/contacts/${contactId}`)
        .then(data => {
          setState(prev => ({
            ...prev,
            contactId,
            contactName: `${data.firstName} ${data.lastName ?? ''}`.trim(),
            contactEmail: data.email ?? prev.contactEmail,
          }));
        })
        .catch(() => {});
    }
  }, []); // run once on mount

  const user = getUser();
  const realtimeChannel = user ? `workspace:${user.workspaceId}` : '';

  useRealtime(realtimeChannel, useCallback((msg) => {
    if (msg.type === 'proposal.generation.progress') {
      const data = msg as unknown as { proposalId: string; message: string; percent: number };
      if (data.proposalId === state.proposalId) {
        setState((prev) => ({
          ...prev,
          generationStep: data.message,
          generationPercent: data.percent,
        }));
      }
    }
    if (msg.type === 'proposal.generation.complete') {
      const data = msg as unknown as { proposalId: string };
      if (data.proposalId === state.proposalId) {
        clearPollInterval();
        router.push(`/proposals/${data.proposalId}`);
      }
    }
    if (msg.type === 'proposal.generation.failed') {
      const data = msg as unknown as { proposalId: string; error?: string };
      if (data.proposalId === state.proposalId) {
        clearPollInterval();
        setState((prev) => ({
          ...prev,
          generationStatus: 'error',
          generationError: data.error || '',
        }));
      }
    }
  }, [state.proposalId, router])); // eslint-disable-line react-hooks/exhaustive-deps

  function clearPollInterval() {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }

  // Fallback polling for Step 3
  useEffect(() => {
    if (step !== 3 || !state.proposalId || state.generationStatus !== 'generating') return;

    clearPollInterval();
    pollRef.current = setInterval(async () => {
      try {
        const res = await apiClient.get<{ status: string; proposalId: string }>(`/proposals/${state.proposalId}`);
        if (res.status === 'done' || res.status === 'draft') {
          clearPollInterval();
          router.push(`/proposals/${state.proposalId}`);
        } else if (res.status === 'error') {
          clearPollInterval();
          setState((prev) => ({ ...prev, generationStatus: 'error' }));
        }
      } catch {
        // keep polling
      }
    }, 3000);

    return clearPollInterval;
  }, [step, state.proposalId, state.generationStatus, router]);

  const handleGenerate = async () => {
    setStep(3);
    setState((prev) => ({
      ...prev,
      generationStatus: 'generating',
      generationStep: '',
      generationPercent: 0,
    }));

    try {
      const totalCents = calcTotalCents(state);
      const payload = {
        title: state.title,
        template: state.template,
        contactId: state.contactId || undefined,
        dealId: state.dealId || undefined,
        brief: state.brief,
        tone: state.tone,
        pricing: {
          mode: state.pricingMode,
          lineItems: state.pricingMode === 'itemized' ? state.lineItems : undefined,
          fixedPriceCents: state.pricingMode === 'fixed' ? state.fixedPriceCents : undefined,
          hourlyRateCents: state.pricingMode === 'hourly' ? state.hourlyRateCents : undefined,
          estimatedHours: state.pricingMode === 'hourly' ? state.estimatedHours : undefined,
          totalCents,
        },
      };

      const res = await apiClient.post<{ proposalId: string }>('/proposals/generate', payload);
      setState((prev) => ({ ...prev, proposalId: res.proposalId }));
    } catch (err) {
      setState((prev) => ({
        ...prev,
        generationStatus: 'error',
        generationError: '',
      }));
    }
  };

  const handleCancel = () => {
    clearPollInterval();
    setStep(2);
    setState((prev) => ({
      ...prev,
      generationStatus: 'idle',
      generationStep: '',
      generationPercent: 0,
      proposalId: '',
    }));
  };

  const handleTryAgain = () => {
    setStep(2);
    setState((prev) => ({
      ...prev,
      generationStatus: 'idle',
      generationStep: '',
      generationPercent: 0,
    }));
  };

  const onChange = (patch: Partial<WizardState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  };

  return (
    <section className="flex min-h-full flex-col items-center bg-slate-50 p-6">
      <div className="w-full max-w-2xl">
        {/* Back link */}
        <button
          className="mb-6 flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
          onClick={() => router.push('/proposals')}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
          </svg>
          {t('editor.back')}
        </button>

        <Typography variant="h1" className="mb-2">
          {t('new.title')}
        </Typography>
        <Typography variant="bodySm" className="mb-8 text-slate-500">
          {t('new.stepOf').replace('{step}', String(step))}
        </Typography>

        <Card className="p-8">
          <StepIndicator step={step} t={t} />

          {step === 1 && (
            <Step1
              state={state}
              onChange={onChange}
              onContinue={() => setStep(2)}
              t={t}
            />
          )}

          {step === 2 && (
            <Step2
              state={state}
              onChange={onChange}
              onBack={() => setStep(1)}
              onGenerate={handleGenerate}
              t={t}
            />
          )}

          {step === 3 && (
            <Step3
              state={state}
              onCancel={handleCancel}
              onTryAgain={handleTryAgain}
              t={t}
            />
          )}
        </Card>
      </div>
    </section>
  );
}
