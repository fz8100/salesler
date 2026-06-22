import { cn } from '@/lib/cn';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'warning';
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
        'inline-flex items-center justify-center gap-2 font-medium rounded-full transition-all duration-200',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100',
        'focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none',
        'active:scale-[0.98]',
        // Variants
        variant === 'primary' &&
          'bg-gradient-to-r from-primary-500 to-primary-600 text-white shadow-sm hover:shadow-md hover:from-primary-600 hover:to-primary-700',
        variant === 'secondary' &&
          'bg-neutral-100 text-neutral-800 hover:bg-neutral-200 shadow-sm',
        variant === 'outline' &&
          'bg-white text-neutral-700 border border-neutral-300 hover:border-neutral-400 hover:bg-neutral-50',
        variant === 'ghost' &&
          'text-neutral-700 hover:bg-neutral-100 active:bg-neutral-200',
        variant === 'danger' &&
          'bg-gradient-to-r from-red-500 to-red-600 text-white shadow-sm hover:shadow-md hover:from-red-600 hover:to-red-700',
        variant === 'success' &&
          'bg-success text-white shadow-sm hover:shadow-md hover:bg-green-700',
        variant === 'warning' &&
          'bg-warning text-white shadow-sm hover:shadow-md hover:bg-orange-700',
        // Sizes
        size === 'sm' && 'h-8 min-h-[44px] px-3 text-sm sm:min-h-0',
        size === 'md' && 'h-10 min-h-[44px] px-4 text-sm sm:min-h-0',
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
