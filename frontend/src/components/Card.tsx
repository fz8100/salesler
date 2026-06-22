import { cn } from '@/lib/cn';
import { type HTMLAttributes, type ElementType } from 'react';

interface CardProps extends HTMLAttributes<HTMLElement> {
  variant?: 'default' | 'dark' | 'gradient' | 'glass' | 'interactive';
  hover?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  as?: ElementType;
}

export default function Card({
  variant = 'default',
  hover,
  padding = 'md',
  as: Element = 'section',
  className,
  ...rest
}: CardProps) {
  return (
    <Element
      className={cn(
        'rounded-[24px]',
        variant === 'default' && 'bg-white shadow-card',
        variant === 'dark' && 'bg-dark-card text-dark-card-text',
        variant === 'gradient' && 'bg-gradient-to-br from-gradient-purple to-gradient-peach text-white',
        variant === 'glass' && 'glass shadow-card',
        variant === 'interactive' && 'bg-white shadow-card transition-all duration-200 hover:shadow-card-hover hover:scale-[1.01] cursor-pointer',
        hover && variant !== 'interactive' && 'hover:shadow-card-hover transition-all duration-200 cursor-pointer',
        padding === 'sm' && 'p-3',
        padding === 'md' && 'p-6',
        padding === 'lg' && 'p-8',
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
      className={cn('flex flex-col gap-1.5 px-6 pt-5 pb-0', className)}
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
      className={cn('text-[18px] leading-[1.4] font-semibold text-neutral-900', className)}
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
      className={cn('text-[14px] leading-[1.5] text-neutral-500', className)}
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
      className={cn('px-6 py-5', className)}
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
