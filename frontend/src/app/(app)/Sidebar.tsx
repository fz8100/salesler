'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';
import { navItems, isNavActive } from '@/lib/navigationConfig';

interface SidebarProps {
  collapsed: boolean;
  toggleCollapsed: () => void;
  currentPath: string;
}

export default function Sidebar({ collapsed, toggleCollapsed, currentPath }: SidebarProps) {
  const t = useTranslations('common.nav');

  return (
    <nav
      className={cn(
        'hidden flex-col bg-white border-r border-neutral-100 md:flex transition-all duration-300',
        collapsed ? 'w-20' : 'w-64',
      )}
      aria-label="Main"
    >
      {/* Sidebar header — logo only */}
      <header className={cn(
        'flex h-16 shrink-0 items-center px-6',
        collapsed ? 'justify-center' : 'justify-between',
      )}>
        <Link href="/dashboard" className="flex items-center">
          {collapsed ? (
            <img src="/logo-icon.svg" alt="Salesler" className="h-9 w-9" />
          ) : (
            <img src="/logo.svg" alt="Salesler" className="h-8" />
          )}
        </Link>
      </header>

      {/* Nav items */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-3 pt-2 space-y-1">
        {navItems.map((item) => {
          const active = isNavActive(currentPath, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                collapsed && 'justify-center px-2',
                active
                  ? 'bg-primary-50 text-primary-700'
                  : 'text-neutral-500 hover:bg-neutral-50 hover:text-neutral-700',
              )}
              title={collapsed ? t(item.labelKey) : undefined}
            >
              <item.Icon className="h-5 w-5 shrink-0" />
              {!collapsed && t(item.labelKey)}
            </Link>
          );
        })}
      </div>

      {/* Collapse toggle at bottom */}
      <div className="shrink-0 border-t border-neutral-100 p-3">
        <button
          onClick={toggleCollapsed}
          className="flex w-full items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm text-neutral-400 transition-colors duration-200 hover:bg-neutral-50 hover:text-neutral-600"
        >
          {collapsed ? (
            <ChevronsRight className="h-4 w-4" />
          ) : (
            <>
              <ChevronsLeft className="h-4 w-4" />
              <Typography variant="bodySm">{t('collapse')}</Typography>
            </>
          )}
        </button>
      </div>
    </nav>
  );
}
