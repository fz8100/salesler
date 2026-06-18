'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronsLeft, ChevronsRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';
import Tooltip from '@/components/Tooltip';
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
        'hidden flex-col bg-gradient-to-b from-primary-950 via-primary-975 to-primary-990 md:flex transition-all duration-300',
        collapsed ? 'w-20' : 'w-64',
      )}
      aria-label="Main"
    >
      {/* Sidebar header -- logo only */}
      <header className={cn(
        'flex h-16 shrink-0 items-center px-5',
        collapsed ? 'justify-center' : 'justify-between',
      )}>
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-sm font-bold text-white shadow-sm">
            S
          </span>
          {!collapsed && (
            <Typography variant="h4" className="text-white">Salesler</Typography>
          )}
        </Link>
      </header>

      {/* Nav items with spacing */}
      <div className="flex-1 overflow-y-auto custom-scrollbar-dark px-3 pt-2 space-y-1">
        {navItems.map((item) => {
          const active = isNavActive(currentPath, item.href);
          const link = (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                collapsed && 'justify-center px-2',
                active
                  ? 'bg-primary-600/20 text-primary-100 border-l-2 border-primary-400'
                  : 'text-slate-400 hover:bg-white/10 hover:text-white',
              )}
            >
              <item.Icon className="h-5 w-5" />
              {!collapsed && t(item.labelKey)}
            </Link>
          );
          return collapsed ? (
            <Tooltip key={item.href} content={t(item.labelKey)} position="right">
              {link}
            </Tooltip>
          ) : (
            link
          );
        })}
      </div>

      {/* Collapse toggle at bottom */}
      <div className="shrink-0 border-t border-white/10 p-3">
        <button
          onClick={toggleCollapsed}
          className="flex w-full items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm text-slate-500 transition-colors duration-200 hover:bg-slate-800 hover:text-slate-300"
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
