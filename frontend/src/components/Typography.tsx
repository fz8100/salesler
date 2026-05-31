import { cn } from '@/lib/cn';
import { type HTMLAttributes, type ElementType } from 'react';

type Variant =
  | 'displayXl'
  | 'displayLg'
  | 'displayMd'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'bodyLg'
  | 'bodyMd'
  | 'bodySm'
  | 'bodyXs'
  | 'caption'
  | 'overline'
  | 'label'
  | 'code';

interface TypographyProps extends HTMLAttributes<HTMLElement> {
  variant?: Variant;
  as?: ElementType;
  truncate?: boolean;
  htmlFor?: string; // Allow htmlFor when rendered as <label>
}

const variantClasses: Record<Variant, string> = {
  displayXl: 'text-5xl font-bold tracking-tight',
  displayLg: 'text-4xl font-bold tracking-tight',
  displayMd: 'text-3xl font-semibold tracking-tight',
  h1: 'text-2xl font-semibold tracking-tight',
  h2: 'text-xl font-semibold tracking-tight',
  h3: 'text-lg font-semibold',
  h4: 'text-base font-semibold',
  h5: 'text-sm font-semibold',
  h6: 'text-xs font-semibold uppercase tracking-wider text-slate-500',
  bodyLg: 'text-lg leading-relaxed',
  bodyMd: 'text-base leading-relaxed',
  bodySm: 'text-sm leading-relaxed',
  bodyXs: 'text-xs leading-relaxed',
  caption: 'text-xs text-slate-500',
  overline: 'text-xs uppercase tracking-wider font-medium text-slate-500',
  label: 'text-sm font-medium text-slate-700',
  code: 'font-mono text-sm bg-slate-100 px-1.5 py-0.5 rounded',
};

const defaultElement: Record<Variant, ElementType> = {
  displayXl: 'h1',
  displayLg: 'h1',
  displayMd: 'h1',
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  h5: 'h5',
  h6: 'h6',
  bodyLg: 'p',
  bodyMd: 'p',
  bodySm: 'p',
  bodyXs: 'p',
  caption: 'span',
  overline: 'span',
  label: 'span',
  code: 'code',
};

export default function Typography({
  variant = 'bodyMd',
  as,
  truncate,
  htmlFor,
  className,
  children,
  ...rest
}: TypographyProps) {
  const Element = as ?? defaultElement[variant];
  return (
    <Element
      className={cn(variantClasses[variant], truncate && 'truncate', className)}
      {...(htmlFor ? { htmlFor } : {})}
      {...rest}
    >
      {children}
    </Element>
  );
}
