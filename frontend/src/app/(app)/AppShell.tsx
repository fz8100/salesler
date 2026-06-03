'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { useAppSelector } from '@/store/hooks';
import { useAuth } from '@/hooks/useAuth';
import Typography from '@/components/Typography';
import ConnectionStatus from '@/components/ConnectionStatus';
import InstallPrompt from '@/components/InstallPrompt';
import UpdatePrompt from '@/components/UpdatePrompt';
import PushPermissionPrompt from '@/components/PushPermissionPrompt';
import NotificationBell from '@/components/NotificationBell';
import SearchTrigger from '@/components/SearchTrigger';
import CommandPalette from '@/components/CommandPalette';
import {
  LayoutDashboard,
  GitBranch,
  FileText,
  Mail,
  Users,
  Settings,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
} from 'lucide-react';

interface NavItem {
  href: string;
  labelKey: string;
  icon: React.ReactNode;
}

const navItems: NavItem[] = [
  { href: '/dashboard', labelKey: 'dashboard', icon: <LayoutDashboard className="h-5 w-5" /> },
  { href: '/pipeline', labelKey: 'pipeline', icon: <GitBranch className="h-5 w-5" /> },
  { href: '/proposals', labelKey: 'proposals', icon: <FileText className="h-5 w-5" /> },
  { href: '/inbox', labelKey: 'inbox', icon: <Mail className="h-5 w-5" /> },
  { href: '/contacts', labelKey: 'contacts', icon: <Users className="h-5 w-5" /> },
  { href: '/settings', labelKey: 'settings', icon: <Settings className="h-5 w-5" /> },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('common.nav');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const user = useAppSelector((s) => s.auth.user);
  const { logout } = useAuth();

  const userName = user?.name ?? '';

  const [collapsed, setCollapsed] = useState(false);

  // Sync from localStorage after hydration to avoid server/client mismatch
  useEffect(() => {
    setCollapsed(localStorage.getItem('sidebar-collapsed') === 'true');
  }, []);

  const togglePalette = useCallback(() => setPaletteOpen((prev) => !prev), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('sidebar-collapsed', String(next));
      return next;
    });
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        togglePalette();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [togglePalette]);

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname.startsWith(href);

  const initials = userName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex h-screen">
      {/* Desktop sidebar */}
      <nav
        className={cn(
          'hidden flex-col bg-white shadow-sidebar md:flex transition-all duration-300',
          collapsed ? 'w-20' : 'w-64',
        )}
        aria-label="Main"
      >
        <header className={cn(
          'flex h-14 items-center border-b border-slate-100 px-4',
          collapsed ? 'justify-center' : 'justify-between',
        )}>
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-accent-500 to-accent-600 text-sm font-bold text-white">
              S
            </span>
            {!collapsed && (
              <Typography variant="h4" className="text-gradient-primary">Salesler</Typography>
            )}
          </Link>
          {!collapsed && (
            <div className="flex items-center gap-1">
              <SearchTrigger onClick={togglePalette} />
              <NotificationBell />
            </div>
          )}
        </header>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-200',
                  collapsed && 'justify-center px-2',
                  active
                    ? 'bg-accent-50 text-accent-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                )}
              >
                {/* Active accent bar */}
                {active && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 rounded-r-full bg-accent-500" />
                )}
                {item.icon}
                {!collapsed && t(item.labelKey)}
              </Link>
            );
          })}
        </div>

        <div className="border-t border-slate-100 p-3">
          {!collapsed && (
            <div className="mb-2 flex items-center gap-2 px-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-100 text-xs font-semibold text-accent-700">
                {initials}
              </span>
              <Typography variant="bodySm" truncate className="text-slate-600">
                {userName}
              </Typography>
            </div>
          )}
          {collapsed && (
            <div className="mb-2 flex justify-center">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-100 text-xs font-semibold text-accent-700">
                {initials}
              </span>
            </div>
          )}
          <button
            onClick={() => void logout()}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-50 hover:text-red-600 transition-colors duration-200',
              collapsed && 'justify-center px-2',
            )}
          >
            <LogOut className="h-4 w-4" />
            {!collapsed && 'Sign out'}
          </button>
          <button
            onClick={toggleCollapsed}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-400 hover:bg-slate-50 hover:text-slate-600 transition-colors duration-200"
          >
            {collapsed ? (
              <ChevronsRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronsLeft className="h-4 w-4" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </nav>

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Mobile top bar */}
        <header className="flex h-12 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-accent-500 to-accent-600 text-xs font-bold text-white">
              S
            </span>
            <Typography variant="h5" className="text-gradient-primary">Salesler</Typography>
          </Link>
          <div className="flex items-center gap-2">
            <SearchTrigger onClick={togglePalette} />
            <NotificationBell />
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1 overflow-y-auto pb-16 md:pb-0">{children}</main>
      </div>

      <ConnectionStatus />
      <InstallPrompt />
      <UpdatePrompt />
      <PushPermissionPrompt />

      {/* Mobile bottom tab bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white md:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors motion-reduce:transition-none',
                active
                  ? 'text-accent-600'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              {item.icon}
              {t(item.labelKey)}
              {active && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-accent-500" />
              )}
            </Link>
          );
        })}
      </nav>

      <CommandPalette open={paletteOpen} onClose={closePalette} />
    </div>
  );
}
