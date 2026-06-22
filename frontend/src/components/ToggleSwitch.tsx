'use client';

import { memo } from 'react';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  size?: 'sm' | 'md';
  disabled?: boolean;
  label?: string;
  className?: string;
}

const ToggleSwitch = memo(function ToggleSwitch({
  checked,
  onChange,
  size = 'md',
  disabled,
  label,
  className,
}: ToggleSwitchProps) {
  const trackSize = size === 'sm' ? 'h-5 w-9' : 'h-6 w-11';
  const dotSize = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const dotTranslate = size === 'sm' ? 'translate-x-4' : 'translate-x-5';

  return (
    <label
      className={cn(
        'inline-flex items-center gap-2',
        disabled && 'opacity-50 cursor-not-allowed',
        !disabled && 'cursor-pointer',
        className,
      )}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className={cn(
          'relative inline-flex shrink-0 rounded-full transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none',
          trackSize,
          checked ? 'bg-primary-500' : 'bg-neutral-200',
        )}
      >
        <span
          className={cn(
            'pointer-events-none inline-block rounded-full bg-white shadow-sm transition-transform duration-200',
            dotSize,
            'mt-1 ml-1',
            checked && dotTranslate,
          )}
        />
      </button>
      {label && (
        <Typography variant="bodySm" className="text-neutral-700">{label}</Typography>
      )}
    </label>
  );
});

export default ToggleSwitch;
