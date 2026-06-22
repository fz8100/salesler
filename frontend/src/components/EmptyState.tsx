import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import Button from '@/components/Button';
import Typography from '@/components/Typography';

interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  className?: string;
  compact?: boolean;
}

const EmptyState = memo(function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'rounded-[24px] bg-neutral-50/50 text-center',
        compact ? 'py-5 px-4' : 'py-10 px-6',
        className,
      )}
    >
      {icon && (
        <div className={cn(
          'mx-auto mb-4 flex items-center justify-center rounded-full bg-white shadow-card text-neutral-400',
          compact ? 'h-10 w-10' : 'h-14 w-14',
        )}>
          {icon}
        </div>
      )}
      <Typography variant="h3" className={cn('text-neutral-700', compact ? 'text-sm' : 'text-sm')}>{title}</Typography>
      {description && (
        <Typography variant="bodyXs" className="mt-1 text-neutral-400">{description}</Typography>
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
            className="text-xs font-medium text-primary-600 transition-colors hover:text-primary-700 hover:underline"
          >
            {secondaryAction.label}
          </button>
        </div>
      )}
    </div>
  );
});

export default EmptyState;
