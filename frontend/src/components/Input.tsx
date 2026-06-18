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
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </Typography>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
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
            'w-full h-12 min-h-[48px] px-3 text-sm bg-white text-slate-900 placeholder-slate-400',
            'border-2 rounded-lg transition-all duration-200',
            'hover:border-accent-400',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:border-primary-500',
            'disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed disabled:hover:border-slate-300',
            hasError
              ? 'border-red-500 focus-visible:ring-red-500'
              : 'border-slate-300 focus-visible:ring-primary-500',
            leftIcon && 'pl-10',
            (rightIcon || showClear) && 'pr-10',
            className,
          )}
          {...rest}
        />
        {(rightIcon || showClear) && (
          <span className="absolute right-3 top-1/2 -translate-y-1/2">
            {showClear ? (
              <button
                type="button"
                onClick={onClear}
                className="rounded p-0.5 text-slate-400 hover:text-slate-600 transition-colors"
                aria-label="Clear"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <span className="text-slate-400">{rightIcon}</span>
            )}
          </span>
        )}
      </div>
      {hasError && (
        <Typography variant="bodySm" id={`${inputId}-error`} className="mt-1.5 text-red-600" role="alert">
          {error}
        </Typography>
      )}
      {!hasError && helperText && (
        <Typography variant="bodySm" id={`${inputId}-helper`} className="mt-1.5 text-slate-500">
          {helperText}
        </Typography>
      )}
    </div>
  );
});

export default Input;
