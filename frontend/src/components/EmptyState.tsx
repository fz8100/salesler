import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import Button from '@/components/Button';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  className?: string;
}

const EmptyState = memo(function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'border-2 border-dashed border-slate-300 bg-slate-50/50 rounded-xl py-12 px-6 text-center',
        className,
      )}
    >
      {icon && (
        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-white shadow-sm text-slate-400 animate-float">
          <div className="scale-125">{icon}</div>
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && (
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      )}
      {action && (
        <div className="mt-4">
          <Button variant="primary" size="sm" onClick={action.onClick}>
            {action.label}
          </Button>
        </div>
      )}
      {secondaryAction && (
        <div className="mt-2">
          <button
            type="button"
            onClick={secondaryAction.onClick}
            className="text-sm font-medium text-accent-600 transition-colors hover:text-accent-700 hover:underline"
          >
            {secondaryAction.label}
          </button>
        </div>
      )}
    </div>
  );
});

export default EmptyState;
