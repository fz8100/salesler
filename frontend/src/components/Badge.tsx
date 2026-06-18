import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface BadgeProps {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
  dot?: boolean;
  pulse?: boolean;
  animate?: boolean;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

const variantClasses: Record<string, string> = {
  default: 'bg-slate-100 text-slate-800 border-slate-200',
  success: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-100 text-amber-800 border-amber-200',
  danger: 'bg-red-100 text-red-800 border-red-200',
  info: 'bg-blue-100 text-blue-800 border-blue-200',
  primary: 'bg-primary-100 text-primary-800 border-primary-200',
  outline: 'border-slate-300 text-slate-600 bg-transparent',
};

const sizeClasses: Record<string, string> = {
  sm: 'px-1.5 py-0.5 text-[10px]',
  md: 'px-2 py-0.5 text-xs',
  lg: 'px-2.5 py-1 text-sm',
};

const Badge = memo(function Badge({
  variant = 'default',
  size = 'md',
  icon,
  dot,
  pulse,
  animate,
  children,
  className,
  style,
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-medium',
        variantClasses[variant],
        sizeClasses[size],
        animate && 'animate-glow-pulse',
        className,
      )}
      style={style}
    >
      {dot && (
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full bg-current',
            pulse && 'animate-pulse-slow',
          )}
        />
      )}
      {icon && <span className="shrink-0">{icon}</span>}
      {children}
    </span>
  );
});

export default Badge;
