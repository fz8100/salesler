'use client';

import { memo, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface Tab {
  label: string;
  value: string;
  icon?: ReactNode;
  badge?: string | number;
}

interface TabsProps {
  tabs: Tab[];
  value: string;
  onChange: (value: string) => void;
  variant?: 'underline' | 'pills' | 'boxed' | 'nav';
  fullWidth?: boolean;
  className?: string;
}

const Tabs = memo(function Tabs({
  tabs,
  value,
  onChange,
  variant = 'underline',
  fullWidth,
  className,
}: TabsProps) {
  return (
    <nav
      className={cn(
        'flex overflow-x-auto scrollbar-hide',
        variant === 'underline' && 'border-b border-slate-200 gap-0',
        variant === 'pills' && 'gap-1 rounded-lg bg-slate-100 p-1',
        variant === 'boxed' && 'gap-1',
        variant === 'nav' && 'gap-6',
        fullWidth && 'w-full',
        className,
      )}
      role="tablist"
    >
      {tabs.map((tab) => {
        const isActive = tab.value === value;
        return (
          <button
            key={tab.value}
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab.value)}
            className={cn(
              'inline-flex items-center gap-1.5 whitespace-nowrap font-medium transition-all duration-200',
              variant === 'underline' && 'transition-[border-color] duration-200 ease-in-out',
              fullWidth && 'flex-1 justify-center',
              // Underline variant
              variant === 'underline' && [
                'border-b-2 px-3 py-2.5 text-sm',
                isActive
                  ? 'border-accent-500 text-accent-600'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300',
              ],
              // Pills variant
              variant === 'pills' && [
                'rounded-md px-3 py-1.5 text-sm',
                isActive
                  ? 'bg-white text-accent-600 shadow-sm'
                  : 'text-slate-500 border border-slate-200 hover:text-slate-700',
              ],
              // Boxed variant
              variant === 'boxed' && [
                'rounded-lg px-3 py-2 text-sm border',
                isActive
                  ? 'bg-accent-50 text-accent-700 border-accent-200'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50',
              ],
              // Nav variant (for top header tabs)
              variant === 'nav' && [
                'px-1 py-2 text-sm border-b-2',
                isActive
                  ? 'text-accent-600 border-accent-500'
                  : 'text-slate-500 border-transparent hover:text-slate-700 hover:border-slate-300',
              ],
            )}
          >
            {tab.icon && <span className="shrink-0">{tab.icon}</span>}
            {tab.label}
            {tab.badge !== undefined && (
              <span
                className={cn(
                  'ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                  isActive
                    ? 'bg-accent-100 text-accent-700'
                    : 'bg-slate-200 text-slate-600',
                )}
              >
                {tab.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
});

export default Tabs;

export function TabPanel({
  id,
  activeTab,
  children,
  className,
}: {
  id: string;
  activeTab: string;
  children: ReactNode;
  className?: string;
}) {
  if (activeTab !== id) return null;
  return (
    <div
      id={`tabpanel-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}`}
      className={cn('animate-fade-in-up', className)}
    >
      {children}
    </div>
  );
}
