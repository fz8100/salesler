import { cn } from '@/lib/cn';
import { type HTMLAttributes, type ElementType } from 'react';

type Variant =
  | 'displayKpi'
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
  displayKpi: 'text-[36px] leading-[1.1] font-bold tracking-[-0.02em]',
  displayXl: 'text-4xl md:text-5xl font-bold tracking-tight',
  displayLg: 'text-3xl md:text-4xl font-bold tracking-tight',
  displayMd: 'text-2xl md:text-3xl font-semibold tracking-tight',
  h1: 'text-[24px] leading-[1.3] font-semibold',
  h2: 'text-[18px] leading-[1.4] font-semibold',
  h3: 'text-lg font-semibold',
  h4: 'text-base font-semibold',
  h5: 'text-sm font-semibold',
  h6: 'text-xs font-semibold uppercase tracking-wider text-neutral-500',
  bodyLg: 'text-lg leading-relaxed',
  bodyMd: 'text-base leading-relaxed',
  bodySm: 'text-[14px] leading-[1.5]',
  bodyXs: 'text-xs leading-relaxed',
  caption: 'text-[12px] leading-[1.4] font-medium text-neutral-500',
  overline: 'text-xs uppercase tracking-wider font-medium text-neutral-500',
  label: 'text-sm font-medium text-neutral-700',
  code: 'font-mono text-sm bg-neutral-100 px-1.5 py-0.5 rounded',
};

const defaultElement: Record<Variant, ElementType> = {
  displayKpi: 'p',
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
