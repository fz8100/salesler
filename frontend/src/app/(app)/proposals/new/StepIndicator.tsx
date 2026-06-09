'use client';

import { Check } from 'lucide-react';
import Typography from '@/components/Typography';
import { cn } from '@/lib/cn';
import type { Step } from './newProposal.types';

interface StepIndicatorProps {
  step: Step;
  t: (key: string) => string;
}

export default function StepIndicator({ step, t }: StepIndicatorProps) {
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
                'flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition-all duration-200',
                step === num
                  ? 'bg-accent-500 text-white'
                  : step > num
                  ? 'bg-accent-100 text-accent-600'
                  : 'bg-slate-100 text-slate-400',
              )}
            >
              {step > num ? <Check className="h-4 w-4" /> : num}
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
