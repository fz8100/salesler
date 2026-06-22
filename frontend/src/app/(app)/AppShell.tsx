'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { hydrateAuth } from '@/store/slices/authSlice';
import { useAuth } from '@/hooks/useAuth';
import { useRealtime } from '@/hooks/useRealtime';
import { refreshAccessToken } from '@/lib/authClient';
import { useSidebarPreference } from '@/hooks/useSidebarPreference';
import { PageHeaderProvider } from '@/contexts/PageHeaderContext';
import { ToastProvider, useToast } from '@/components/Toast';
import ConnectionStatus from '@/components/ConnectionStatus';
import InstallPrompt from '@/components/InstallPrompt';
import UpdatePrompt from '@/components/UpdatePrompt';
import PushPermissionPrompt from '@/components/PushPermissionPrompt';
import CommandPalette from '@/components/CommandPalette';
import Sidebar from './Sidebar';
import TopHeader from './TopHeader';
import AppBanners from './AppBanners';
import { navItems, isNavActive } from '@/lib/navigationConfig';

/* ── Theme toggle hook ── */

function useThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('theme');
    if (stored === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      setIsDark(true);
    }
  }, []);

  const toggle = useCallback(() => {
    const next = !isDark;
    setIsDark(next);
    if (next) {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('theme', 'light');
    }
  }, [isDark]);

  return { isDark, toggle };
}

/* ── Realtime toast listener ── */

function RealtimeToastListener() {
  const { addToast } = useToast();
  const t = useTranslations('realtime');
  const user = useAppSelector((s) => s.auth.user);
  const dispatch = useAppDispatch();
  const channel = user ? `workspace:${user.workspaceId}` : '';

  useRealtime(channel, (msg) => {
    if (msg.type === 'deal.created') {
      addToast(t('newDealCreated'), 'success');
    } else if (msg.type === 'proposal.viewed') {
      addToast(t('proposalViewed'), 'info');
    } else if (msg.type === 'proposal.accepted' || msg.type === 'proposal.signed') {
      addToast(t('proposalSigned'), 'success');
    } else if (msg.type === 'proposal.rejected') {
      addToast(t('proposalDeclined'), 'warning');
    } else if (msg.type === 'proposal.expired') {
      addToast(t('proposalExpired'), 'warning');
    } else if (msg.type === 'email.received') {
      addToast(t('newEmailReceived'), 'info');
    } else if (msg.type === 'billing.tier_changed') {
      const tierName = typeof msg.tier === 'string'
        ? msg.tier.charAt(0).toUpperCase() + msg.tier.slice(1)
        : '';
      addToast(t('tierChanged', { tier: tierName }), 'info');
      void refreshAccessToken().then(() => {
        dispatch(hydrateAuth());
      });
    }
  });

  return null;
}

/* ── Main shell ── */

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('common.nav');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const user = useAppSelector((s) => s.auth.user);
  const { logout } = useAuth();
  const { isDark, toggle: toggleTheme } = useThemeToggle();

  const userName = user?.name ?? '';
  const userEmail = user?.email ?? '';

  const { collapsed, toggle: toggleCollapsed } = useSidebarPreference('sidebar-collapsed');

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((err: unknown) => { console.warn('SW registration failed', err); });
    }
  }, []);

  const togglePalette = useCallback(() => setPaletteOpen((prev) => !prev), []);
  const closePalette = useCallback(() => setPaletteOpen(false), []);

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

  const initials = userName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <ToastProvider>
    <PageHeaderProvider>
    <RealtimeToastListener />
    <div className="flex h-screen">
      {/* Desktop sidebar */}
      <Sidebar
        collapsed={collapsed}
        toggleCollapsed={toggleCollapsed}
        currentPath={pathname}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* Top header bar */}
        <TopHeader
          togglePalette={togglePalette}
          userName={userName}
          userEmail={userEmail}
          initials={initials}
          onLogout={() => void logout()}
          onToggleTheme={toggleTheme}
          isDark={isDark}
        />

        {/* Email verification banner */}
        <AppBanners showVerification={user?.emailVerified === false} />

        {/* Main content */}
        <main className="flex min-h-0 flex-1 flex-col pb-16 md:pb-0">
          <div key={pathname} className="flex min-h-0 flex-1 flex-col overflow-y-auto animate-fade-in-up">
            {children}
          </div>
        </main>
      </div>

      <ConnectionStatus />
      <InstallPrompt />
      <UpdatePrompt />
      <PushPermissionPrompt />

      {/* Mobile bottom tab bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-neutral-100 bg-white md:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const active = isNavActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors motion-reduce:transition-none',
                active
                  ? 'text-primary-600'
                  : 'text-neutral-500 hover:text-neutral-700',
              )}
            >
              <item.Icon className="h-5 w-5" />
              {t(item.labelKey)}
              {active && (
                <span className="absolute bottom-1 h-1 w-1 rounded-full bg-primary-500" />
              )}
            </Link>
          );
        })}
      </nav>

      <CommandPalette open={paletteOpen} onClose={closePalette} />
    </div>
    </PageHeaderProvider>
    </ToastProvider>
  );
}
