import { cn } from '@/lib/cn';
import { type HTMLAttributes, type ElementType } from 'react';

interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: 'ambient' | 'raised' | 'flat' | 'glass';
  hover?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: ElementType;
}

export default function Card({
  variant = 'ambient',
  hover,
  padding = 'md',
  as: Element = 'section',
  className,
  ...rest
}: CardProps) {
  return (
    <Element
      className={cn(
        'rounded-xl border border-slate-200',
        variant === 'ambient' && 'bg-white shadow-ambient',
        variant === 'raised' && 'bg-white shadow-raised',
        variant === 'flat' && 'bg-white shadow-none',
        variant === 'glass' && 'glass border-white/20 shadow-ambient',
        hover && 'hover:shadow-xl hover:-translate-y-1 transition-all duration-200 cursor-pointer',
        padding === 'sm' && 'p-3',
        padding === 'md' && 'p-4 sm:p-5',
        padding === 'lg' && 'p-6 sm:p-8',
        padding === 'none' && '',
        className,
      )}
      {...rest}
    />
  );
}

export function CardHeader({
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col gap-1.5 p-5 pb-0', className)}
      {...rest}
    />
  );
}

export function CardTitle({
  className,
  ...rest
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-lg font-semibold text-slate-900', className)}
      {...rest}
    />
  );
}

export function CardDescription({
  className,
  ...rest
}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-sm text-slate-500', className)}
      {...rest}
    />
  );
}

export function CardContent({
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('p-5', className)}
      {...rest}
    />
  );
}

export function CardFooter({
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex items-center p-5 pt-0', className)}
      {...rest}
    />
  );
}
