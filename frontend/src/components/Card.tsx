import { cn } from '@/lib/cn';
import { type HTMLAttributes, type ElementType } from 'react';

interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: 'ambient' | 'raised' | 'flat';
  as?: ElementType;
}

export default function Card({
  variant = 'ambient',
  as: Element = 'section',
  className,
  ...rest
}: CardProps) {
  return (
    <Element
      className={cn(
        'bg-white rounded-card border border-slate-200',
        variant === 'ambient' && 'shadow-ambient',
        variant === 'raised' && 'shadow-raised',
        variant === 'flat' && 'shadow-none',
        className,
      )}
      {...rest}
    />
  );
}
