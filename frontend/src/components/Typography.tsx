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
  htmlFor?: string;
}

const variantClasses: Record<Variant, string> = {
  displayXl: 'text-4xl md:text-5xl font-bold tracking-tight font-poppins',
  displayLg: 'text-3xl md:text-4xl font-bold tracking-tight font-poppins',
  displayMd: 'text-2xl md:text-3xl font-semibold tracking-tight font-poppins',
  h1: 'text-2xl font-semibold tracking-tight font-poppins',
  h2: 'text-xl font-semibold tracking-tight font-poppins',
  h3: 'text-lg font-semibold font-poppins',
  h4: 'text-base font-semibold font-poppins',
  h5: 'text-sm font-semibold font-poppins',
  /** @deprecated Use `overline` instead — h6 is not a true heading */
  h6: 'text-xs font-semibold uppercase tracking-wider text-slate-500 font-inter',
  bodyLg: 'text-lg leading-relaxed font-inter',
  bodyMd: 'text-base leading-relaxed font-inter',
  bodySm: 'text-sm leading-relaxed font-inter',
  bodyXs: 'text-xs leading-relaxed font-inter',
  caption: 'text-xs text-slate-500 font-inter',
  overline: 'text-xs uppercase tracking-wider font-medium text-slate-500 font-inter',
  label: 'text-sm font-medium text-slate-700 font-inter',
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
