import { cn } from '@/lib/cn';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading,
    iconLeft,
    iconRight,
    className,
    children,
    disabled,
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium rounded transition-colors',
        'disabled:opacity-50 disabled:cursor-not-allowed',
        'focus-visible:outline-2 focus-visible:outline-accent-500 focus-visible:outline-offset-2',
        // Variants
        variant === 'primary' &&
          'bg-accent-500 text-white hover:bg-accent-600 active:bg-accent-700',
        variant === 'secondary' &&
          'bg-white text-slate-900 border border-slate-300 hover:bg-slate-50 active:bg-slate-100',
        variant === 'ghost' &&
          'text-slate-700 hover:bg-slate-100 active:bg-slate-200',
        variant === 'danger' &&
          'bg-red-500 text-white hover:bg-red-600 active:bg-red-700',
        // Sizes
        size === 'sm' && 'h-8 px-3 text-sm',
        size === 'md' && 'h-10 px-4 text-sm',
        size === 'lg' && 'h-12 px-5 text-base',
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size={size} /> : iconLeft}
      {children}
      {!loading && iconRight}
    </button>
  );
});

export default Button;

function Spinner({ size }: { size: 'sm' | 'md' | 'lg' }) {
  const cls =
    size === 'sm' ? 'h-3.5 w-3.5' : size === 'md' ? 'h-4 w-4' : 'h-5 w-5';
  return (
    <svg className={cn(cls, 'animate-spin')} viewBox="0 0 24 24" fill="none">
      <circle
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M12 2a10 10 0 0 1 10 10"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
