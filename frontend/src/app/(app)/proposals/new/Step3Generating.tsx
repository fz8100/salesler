'use client';

import { useState, useEffect } from 'react';
import { Sparkles, AlertTriangle, Check } from 'lucide-react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { cn } from '@/lib/cn';
import type { WizardState } from './newProposal.types';

const GENERATION_STEPS = [
  'new.generating.steps.analyzing',
  'new.generating.steps.drafting',
  'new.generating.steps.scope',
  'new.generating.steps.pricing',
  'new.generating.steps.polishing',
];

interface StreamedSection {
  id: string;
  title: string;
  type: string;
}

interface Step3Props {
  state: WizardState;
  streamedSections: StreamedSection[];
  onCancel: () => void;
  onTryAgain: () => void;
  t: (key: string) => string;
}

export default function Step3Generating({ state, streamedSections, onCancel, onTryAgain, t }: Step3Props) {
  const [displayStep, setDisplayStep] = useState(0);
  const [visibleIds, setVisibleIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (state.generationStatus !== 'generating') return;
    const interval = setInterval(() => {
      setDisplayStep((prev) => (prev + 1) % GENERATION_STEPS.length);
    }, 3500);
    return () => clearInterval(interval);
  }, [state.generationStatus]);

  // Fade-in newly arrived sections after a short delay
  useEffect(() => {
    if (streamedSections.length === 0) return;
    const latest = streamedSections[streamedSections.length - 1];
    if (visibleIds.has(latest.id)) return;
    const timer = setTimeout(() => {
      setVisibleIds((prev) => new Set(prev).add(latest.id));
    }, 100);
    return () => clearTimeout(timer);
  }, [streamedSections, visibleIds]);

  if (state.generationStatus === 'error') {
    return (
      <div className="flex flex-col items-center py-16 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
          <AlertTriangle className="h-8 w-8 text-red-500" />
        </div>
        <Typography variant="h3" className="mb-2">
          {t('new.generating.error')}
        </Typography>
        <Typography variant="bodySm" className="mb-8 text-neutral-500">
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
    <div className="flex flex-col items-center py-12 text-center">
      <div className="relative mb-6">
        <div className="h-20 w-20 animate-spin rounded-full border-4 border-neutral-100 border-t-primary-500" />
        <div className="absolute inset-0 flex items-center justify-center">
          <Sparkles className="h-8 w-8 text-primary-500" />
        </div>
      </div>

      <Typography variant="h2" className="mb-3">
        {t('new.generating.title')}
      </Typography>

      <Typography variant="bodyMd" className="mb-2 min-h-[1.5rem] text-neutral-600 transition-all">
        {state.generationStep || t(GENERATION_STEPS[displayStep])}
      </Typography>

      {state.generationPercent > 0 && (
        <div className="mb-4 w-64">
          <div className="h-1.5 w-full rounded-full bg-neutral-100">
            <div
              className="h-1.5 rounded-full bg-primary-500 transition-all duration-500"
              style={{ width: `${state.generationPercent}%` }}
            />
          </div>
        </div>
      )}

      {streamedSections.length > 0 && (
        <div className="mb-6 w-full max-w-sm text-left">
          <Typography variant="bodyXs" className="mb-2 text-neutral-400">
            {t('new.generating.sectionsProgress')
              .replace('{current}', String(streamedSections.length))
            }
          </Typography>
          <div className="space-y-1.5">
            {streamedSections.map((section) => (
              <div
                key={section.id}
                className={cn(
                  'flex items-center gap-2 rounded-lg border border-neutral-100 bg-white px-3 py-2 text-sm transition-all duration-500',
                  visibleIds.has(section.id) ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
                )}
              >
                <Check className="h-3.5 w-3.5 flex-shrink-0 text-green-500" />
                <span className="truncate text-neutral-700">{section.title}</span>
                <span className="ml-auto flex-shrink-0 text-xs text-neutral-400 capitalize">
                  {section.type.replace(/_/g, ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <Typography variant="bodyXs" className="mb-6 text-neutral-400">
        {t('new.generating.estimatedTime')}
      </Typography>

      <Button variant="ghost" size="sm" onClick={onCancel}>
        {t('new.generating.cancel')}
      </Button>
    </div>
  );
}
