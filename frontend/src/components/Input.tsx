import { cn } from '@/lib/cn';
import { forwardRef, type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { error, className, ...rest },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        'w-full h-10 px-3 text-sm bg-white text-slate-900 placeholder-slate-400',
        'border rounded transition-colors',
        'focus:outline-none focus:ring-2 focus:ring-accent-500/20 focus:border-accent-500',
        'disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed',
        error
          ? 'border-red-400 focus:ring-red-500/20 focus:border-red-500'
          : 'border-slate-300',
        className,
      )}
      {...rest}
    />
  );
});

export default Input;
