import { cn } from '@/lib/cn';
import { type HTMLAttributes, type ElementType } from 'react';

interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: 'ambient' | 'raised' | 'flat' | 'glass' | 'interactive';
  hover?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: ElementType;
  accentBar?: boolean;
}

export default function Card({
  variant = 'ambient',
  hover,
  padding = 'md',
  accentBar,
  as: Element = 'section',
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Element
      className={cn(
        'relative rounded-xl border border-slate-100 bg-white',
        variant === 'ambient' && 'shadow-sm shadow-[0_1px_3px_0_rgb(0_0_0/0.04)]',
        variant === 'raised' && 'shadow-raised',
        variant === 'flat' && 'shadow-none',
        variant === 'glass' && 'glass border-white/20 shadow-ambient',
        variant === 'interactive' && 'shadow-[0_1px_3px_0_rgb(0_0_0/0.04)] transition-all duration-200 hover:shadow-raised hover:-translate-y-0.5 hover:border-accent-200 cursor-pointer',
        hover && variant !== 'interactive' && 'hover:shadow-raised hover:-translate-y-0.5 transition-all duration-200 cursor-pointer',
        padding === 'sm' && 'p-3',
        padding === 'md' && 'p-4 sm:p-5',
        padding === 'lg' && 'p-6 sm:p-8',
        padding === 'none' && '',
        className,
      )}
      {...rest}
    >
      {accentBar && (
        <div className="absolute top-0 left-0 right-0 h-[3px] bg-primary-500 rounded-t-xl pointer-events-none" />
      )}
      {children}
    </Element>
  );
}

export function CardHeader({
  className,
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col gap-1.5 p-0', className)}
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
      className={cn('text-base font-semibold text-slate-900', className)}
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
      className={cn('p-0', className)}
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
      className={cn('flex items-center px-6 pb-5 pt-0', className)}
      {...rest}
    />
  );
}
