'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import { cn } from '@/lib/cn';
import { useAppSelector } from '@/store/hooks';
import {
  BarChart3,
  Building2,
  Users,
  ScrollText,
  Settings,
  ArrowLeft,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';

const NAV_ITEMS = [
  { key: 'overview', href: '/admin', icon: <BarChart3 className="h-5 w-5" /> },
  { key: 'workspaces', href: '/admin/workspaces', icon: <Building2 className="h-5 w-5" /> },
  { key: 'users', href: '/admin/users', icon: <Users className="h-5 w-5" /> },
  { key: 'audit', href: '/admin/audit', icon: <ScrollText className="h-5 w-5" /> },
  { key: 'settings', href: '/admin/settings', icon: <Settings className="h-5 w-5" /> },
] as const;

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations('admin.nav');
  const tCommonNav = useTranslations('common.nav');
  const pathname = usePathname();
  const router = useRouter();

  const user = useAppSelector((s) => s.auth.user);
  const isHydrated = useAppSelector((s) => s.auth.isHydrated);

  // Guard: redirect non-superadmins after auth state is hydrated
  useEffect(() => {
    if (isHydrated && user !== null && !user.isSuperAdmin) {
      router.replace('/dashboard');
    }
  }, [isHydrated, user, router]);

  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('admin-sidebar-collapsed') === 'true';
  });

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem('admin-sidebar-collapsed', String(next));
      return next;
    });
  }, []);

  const isActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin';
    return pathname.startsWith(href);
  };

  return (
    <div className="flex h-screen">
      {/* Sidebar */}
      <nav
        className={cn(
          'hidden flex-col bg-slate-900 shadow-sidebar md:flex transition-all duration-300',
          collapsed ? 'w-20' : 'w-64',
        )}
        aria-label={t('title')}
      >
        <header className={cn(
          'flex h-14 items-center border-b border-slate-800 px-4',
          collapsed && 'justify-center',
        )}>
          <Link href="/admin" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-800 text-sm font-bold text-white">
              A
            </span>
            {!collapsed && (
              <Typography variant="h4" className="text-white">
                {t('title')}
              </Typography>
            )}
          </Link>
        </header>
        <ul className="flex-1 space-y-1 overflow-y-auto custom-scrollbar p-2">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <li key={item.key}>
                <Link
                  href={item.href}
                  className={cn(
                    'group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-200',
                    collapsed && 'justify-center px-2',
                    active
                      ? 'bg-slate-800 font-medium text-white'
                      : 'text-slate-400 hover:bg-slate-800 hover:text-white',
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 rounded-r-full bg-accent-400" />
                  )}
                  {item.icon}
                  {!collapsed && t(item.key)}
                </Link>
              </li>
            );
          })}
        </ul>
        <footer className="border-t border-slate-800 p-3 space-y-1">
          <Link
            href="/dashboard"
            className={cn(
              'flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-slate-800 hover:text-white transition-colors duration-200',
              collapsed && 'justify-center px-2',
            )}
          >
            <ArrowLeft className="h-4 w-4" />
            {!collapsed && t('backToApp')}
          </Link>
          <button
            onClick={toggleCollapsed}
            className={cn(
              'flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:bg-slate-800 hover:text-slate-300 transition-colors duration-200',
              collapsed && 'justify-center px-2',
            )}
          >
            {collapsed ? (
              <ChevronsRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronsLeft className="h-4 w-4" />
                <Typography variant="bodySm">{tCommonNav('collapse')}</Typography>
              </>
            )}
          </button>
        </footer>
      </nav>

      {/* Mobile header */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center gap-4 border-b border-slate-200 px-4 md:hidden">
          <Typography variant="h4">{t('title')}</Typography>
          <nav className="flex gap-2 overflow-x-auto scrollbar-hide" aria-label={t('title')}>
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors duration-200',
                  isActive(item.href)
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                )}
              >
                {item.icon}
                {t(item.key)}
              </Link>
            ))}
          </nav>
        </header>

        <main className="flex-1 overflow-y-auto bg-slate-50">{children}</main>
      </div>
    </div>
  );
}
