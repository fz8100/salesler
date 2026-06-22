'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Input from '@/components/Input';
import { cn } from '@/lib/cn';
import { formatUSD, parseDollars, calcLineTotal, calcTotalCents } from './newProposal.helpers';
import type { WizardState, PricingLineItem } from './newProposal.types';

interface Step2Props {
  state: WizardState;
  onChange: (patch: Partial<WizardState>) => void;
  onBack: () => void;
  onGenerate: () => void;
  t: (key: string) => string;
}

export default function Step2Brief({ state, onChange, onBack, onGenerate, t }: Step2Props) {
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

      <div className="mb-5">
        <div className="mb-1.5 flex items-center justify-between">
          <Typography variant="label" as="label">
            {t('new.briefLabel')}
          </Typography>
          <Typography variant="bodyXs" className="text-neutral-400">
            {state.brief.length} {t('new.briefHint')}
          </Typography>
        </div>
        <textarea
          rows={10}
          className="w-full rounded-lg border-2 border-neutral-300 px-3 py-2 text-sm text-neutral-900 placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
          placeholder={t('new.briefPlaceholder')}
          value={state.brief}
          onChange={(e) => onChange({ brief: e.target.value })}
        />
      </div>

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
                'rounded-xl border-2 px-4 py-2 text-sm font-medium transition-all duration-200 active:scale-95',
                state.tone === key
                  ? 'border-primary-500 bg-primary-50 text-primary-700'
                  : 'border-neutral-200 text-neutral-600 hover:border-neutral-300 hover:bg-neutral-50',
              )}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-8">
        <Typography variant="label" as="label" className="mb-2 block">
          {t('new.pricing')}
        </Typography>

        <div className="mb-4 flex rounded-xl border border-neutral-200 bg-neutral-50 p-0.5">
          {pricingModes.map(({ key, labelKey }) => (
            <button
              key={key}
              onClick={() => onChange({ pricingMode: key })}
              className={cn(
                'flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
                state.pricingMode === key
                  ? 'bg-white text-neutral-900 shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-700',
              )}
            >
              {t(labelKey)}
            </button>
          ))}
        </div>

        {state.pricingMode === 'itemized' && (
          <div>
            {state.lineItems.length > 0 && (
              <div className="mb-3 overflow-x-auto rounded-xl border-2 border-neutral-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-neutral-100 bg-neutral-50 text-left">
                      <th className="px-3 py-2 font-medium text-neutral-600">{t('new.lineItem.description')}</th>
                      <th className="w-16 px-3 py-2 font-medium text-neutral-600">{t('new.lineItem.quantity')}</th>
                      <th className="w-28 px-3 py-2 font-medium text-neutral-600">{t('new.lineItem.unitPrice')}</th>
                      <th className="w-24 px-3 py-2 font-medium text-neutral-600">{t('new.lineItem.total')}</th>
                      <th className="w-10 px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {state.lineItems.map((item) => (
                      <tr key={item.id} className="border-b border-neutral-50">
                        <td className="px-3 py-2">
                          <input
                            className="w-full border-none bg-transparent text-sm text-neutral-900 placeholder-neutral-400 focus:outline-none"
                            placeholder={t('new.lineItem.description')}
                            value={item.description}
                            onChange={(e) => updateLineItem(item.id, { description: e.target.value })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={1}
                            className="w-full border-none bg-transparent text-sm text-neutral-900 focus:outline-none"
                            value={item.quantity}
                            onChange={(e) => updateLineItem(item.id, { quantity: Math.max(1, parseInt(e.target.value) || 1) })}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            className="w-full border-none bg-transparent text-sm text-neutral-900 focus:outline-none"
                            value={item.unitPriceCents / 100}
                            onChange={(e) =>
                              updateLineItem(item.id, {
                                unitPriceCents: Math.round((parseFloat(e.target.value) || 0) * 100),
                              })
                            }
                          />
                        </td>
                        <td className="px-3 py-2 text-neutral-600">
                          {formatUSD(item.totalCents)}
                        </td>
                        <td className="px-3 py-2">
                          <button
                            onClick={() => removeLineItem(item.id)}
                            className="flex h-6 w-6 items-center justify-center rounded hover:bg-red-50 hover:text-red-500 transition-all duration-200 active:scale-95"
                          >
                            <X className="h-3.5 w-3.5" />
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
          {t('new.generateButton')}
        </Button>
      </div>
    </div>
  );
}
