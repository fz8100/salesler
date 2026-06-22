'use client';

import { useState } from 'react';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { cn } from '@/lib/cn';
import type { ProposalSection } from './proposalEditor.types';

interface AiAssistPanelProps {
  activeSection: ProposalSection | null;
  onApply: (prompt: string) => Promise<void>;
  aiLoading: boolean;
  t: (key: string) => string;
}

export default function AiAssistPanel({ activeSection, onApply, aiLoading, t }: AiAssistPanelProps) {
  const [customPrompt, setCustomPrompt] = useState('');

  const textPresets = [
    { labelKey: 'editor.aiPresets.shorter', prompt: 'Make this section shorter and more concise.' },
    { labelKey: 'editor.aiPresets.formal', prompt: 'Make this section more formal and professional.' },
    { labelKey: 'editor.aiPresets.casual', prompt: 'Make this section more casual and approachable.' },
    { labelKey: 'editor.aiPresets.confident', prompt: 'Make this section more confident and assertive.' },
    { labelKey: 'editor.aiPresets.value', prompt: 'Emphasize the value and benefits to the client.' },
  ];

  const termsPresets = [
    { labelKey: 'editor.aiPresets.friendly', prompt: 'Make the terms friendlier and easier to understand.' },
    { labelKey: 'editor.aiPresets.cancellation', prompt: 'Add a clear cancellation clause to the terms.' },
  ];

  const presets = activeSection?.type === 'terms' ? termsPresets : textPresets;

  return (
    <div className="flex h-full flex-col">
      <Typography variant="h5" className="mb-4 text-neutral-700">
        {t('editor.aiAssist')}
      </Typography>
      {!activeSection ? (
        <Typography variant="bodySm" className="text-neutral-400">
          Select a section to use AI assist.
        </Typography>
      ) : (
        <>
          <div className="mb-4 space-y-2">
            {presets.map(({ labelKey, prompt }) => (
              <button
                key={labelKey}
                disabled={aiLoading}
                onClick={() => onApply(prompt)}
                className={cn(
                  'w-full rounded-xl border-2 border-neutral-200 px-3 py-2 text-left text-sm text-neutral-700',
                  'transition-all duration-200 active:scale-95',
                  'hover:border-primary-300 hover:bg-primary-50 hover:text-primary-700',
                  'disabled:cursor-not-allowed disabled:opacity-50',
                )}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>
          <div className="mt-auto space-y-2">
            <textarea
              rows={3}
              className="w-full rounded-lg border-2 border-neutral-300 px-3 py-2 text-sm placeholder-neutral-400 transition-all duration-200 hover:border-primary-400 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:border-primary-500 focus-visible:outline-none"
              placeholder={t('editor.aiCustomPrompt')}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              disabled={aiLoading}
            />
            <Button
              size="sm"
              className="w-full active:scale-95"
              loading={aiLoading}
              disabled={!customPrompt.trim() || aiLoading}
              onClick={() => {
                onApply(customPrompt);
                setCustomPrompt('');
              }}
            >
              {aiLoading ? t('editor.aiLoading') : t('editor.aiApply')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
