import { cn } from '@/lib/cn';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success' | 'warning';
  size?: 'xs' | 'sm' | 'md' | 'lg';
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
        'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-200',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:active:scale-100',
        'focus-visible:ring-2 focus-visible:ring-primary-500 focus-visible:ring-offset-2 focus-visible:outline-none',
        'active:scale-95',
        // Variants
        variant === 'primary' &&
          'bg-gradient-to-r from-accent-500 to-accent-600 text-white shadow-sm hover:shadow-md hover:from-accent-600 hover:to-accent-700 relative overflow-hidden [&:hover::after]:animate-[shineSweep_0.6s_ease-in-out] after:absolute after:inset-0 after:translate-x-[-100%] after:bg-gradient-to-r after:from-transparent after:via-white/20 after:to-transparent after:pointer-events-none',
        variant === 'secondary' &&
          'bg-white text-accent-700 border-2 border-accent-300 hover:border-accent-400 hover:bg-accent-50 shadow-sm hover:shadow-md',
        variant === 'outline' &&
          'bg-white text-slate-700 border-2 border-slate-300 hover:border-slate-400 hover:bg-slate-50',
        variant === 'ghost' &&
          'text-slate-700 hover:bg-slate-100 active:bg-slate-200',
        variant === 'danger' &&
          'bg-gradient-to-r from-red-500 to-red-600 text-white shadow-sm hover:shadow-md hover:from-red-600 hover:to-red-700',
        variant === 'success' &&
          'bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-sm hover:shadow-md hover:from-emerald-600 hover:to-emerald-700',
        variant === 'warning' &&
          'bg-gradient-to-r from-amber-500 to-amber-600 text-white shadow-sm hover:shadow-md hover:from-amber-600 hover:to-amber-700',
        // Sizes
        size === 'xs' && 'h-7 px-2.5 text-xs gap-1.5 rounded-md',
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

function Spinner({ size }: { size: 'xs' | 'sm' | 'md' | 'lg' }) {
  const cls =
    size === 'xs' ? 'h-3 w-3' : size === 'sm' ? 'h-3.5 w-3.5' : size === 'md' ? 'h-4 w-4' : 'h-5 w-5';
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
