import { cn } from '@/lib/cn';
import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';
import Typography from '@/components/Typography';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: string;
  label?: string;
  helperText?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  onClear?: () => void;
}

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { error, label, helperText, leftIcon, rightIcon, onClear, className, id, required, value, ...rest },
  ref,
) {
  const inputId = id || (label ? `input-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);
  const hasError = !!error;
  const showClear = onClear && value;

  return (
    <div className="w-full">
      {label && (
        <Typography variant="label" as="label" htmlFor={inputId}
          className="mb-1.5 block">
          {label}
          {required && <span className="ml-0.5 text-danger">*</span>}
        </Typography>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400">
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          value={value}
          required={required}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined}
          className={cn(
            'w-full h-12 min-h-[48px] px-4 text-sm bg-neutral-50 text-neutral-900 placeholder-neutral-400',
            'rounded-full transition-all duration-200',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:bg-white',
            'disabled:bg-neutral-100 disabled:text-neutral-400 disabled:cursor-not-allowed',
            hasError
              ? 'ring-2 ring-red-500 focus-visible:ring-red-500'
              : 'focus-visible:ring-primary-500',
            leftIcon && 'pl-11',
            (rightIcon || showClear) && 'pr-11',
            className,
          )}
          {...rest}
        />
        {(rightIcon || showClear) && (
          <span className="absolute right-4 top-1/2 -translate-y-1/2">
            {showClear ? (
              <button
                type="button"
                onClick={onClear}
                className="rounded-full p-0.5 text-neutral-400 hover:text-neutral-600 transition-colors"
                aria-label="Clear"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <span className="text-neutral-400">{rightIcon}</span>
            )}
          </span>
        )}
      </div>
      {hasError && (
        <Typography variant="bodySm" id={`${inputId}-error`} className="mt-1.5 text-danger" role="alert">
          {error}
        </Typography>
      )}
      {!hasError && helperText && (
        <Typography variant="bodySm" id={`${inputId}-helper`} className="mt-1.5 text-neutral-500">
          {helperText}
        </Typography>
      )}
    </div>
  );
});

export default Input;
