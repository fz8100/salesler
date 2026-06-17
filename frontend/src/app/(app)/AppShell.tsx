'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { useAppSelector } from '@/store/hooks';
import { useAuth } from '@/hooks/useAuth';
import { useRealtime } from '@/hooks/useRealtime';
import { PageHeaderProvider, usePageHeader } from '@/contexts/PageHeaderContext';
import Tabs from '@/components/Tabs';
import Typography from '@/components/Typography';
import Tooltip from '@/components/Tooltip';
import ConnectionStatus from '@/components/ConnectionStatus';
import InstallPrompt from '@/components/InstallPrompt';
import UpdatePrompt from '@/components/UpdatePrompt';
import PushPermissionPrompt from '@/components/PushPermissionPrompt';
import NotificationBell from '@/components/NotificationBell';
import { useResendVerificationMutation } from '@/store/api/authApi';
import SearchTrigger from '@/components/SearchTrigger';
import CommandPalette from '@/components/CommandPalette';
import { ToastProvider, useToast } from '@/components/Toast';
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
  User,
  ChevronDown,
  ChevronLeft,
  AlertTriangle,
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

/* ── Page title in top header ── */

/** Map pathname to a nav label key, falling back for sub-pages */
function deriveNavLabel(pathname: string, items: NavItem[]): string | undefined {
  // Exact match first
  const exact = items.find((i) => i.href === pathname);
  if (exact) return exact.labelKey;
  // Prefix match for sub-pages (e.g. /settings/workspace → settings)
  const prefix = items
    .filter((i) => i.href !== '/')
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => pathname.startsWith(i.href));
  if (prefix) return prefix.labelKey;
  // Special routes not in nav — map to closest nav parent
  if (pathname.startsWith('/deals')) return 'pipeline';
  return undefined;
}

function PageTitle() {
  const { config } = usePageHeader();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('common.nav');

  const hasTabs = config.tabs && config.tabs.length > 0 && config.activeTab && config.onTabChange;

  // Context title takes priority; fall back to pathname-derived label
  const title = config.title ?? (() => {
    const key = deriveNavLabel(pathname, navItems);
    return key ? t(key) : undefined;
  })();

  if (!title && !config.showBackButton && !hasTabs) return <div />;

  return (
    <div className="flex items-center gap-3 min-w-0 flex-1">
      {config.showBackButton && (
        <button
          type="button"
          onClick={() => (config.onBack ? config.onBack() : router.back())}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600"
          aria-label={config.backLabel ?? t('back')}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      )}
      {hasTabs ? (
        <div className="flex-1 min-w-0 overflow-x-auto scrollbar-hide">
          <Tabs
            tabs={config.tabs!.map((tab) => ({ label: tab.label, value: tab.id, icon: tab.icon }))}
            value={config.activeTab!}
            onChange={config.onTabChange!}
            variant="nav"
          />
        </div>
      ) : (
        <div className="min-w-0">
          <Typography
            variant={config.showBackButton ? 'bodySm' : 'h5'}
            className={cn(
              'truncate',
              config.showBackButton ? 'font-medium text-slate-900' : 'text-sm font-semibold text-slate-900 sm:text-base lg:text-lg',
            )}
          >
            {title}
          </Typography>
          {config.description && (
            <Typography variant="bodyXs" className="hidden truncate text-slate-500 sm:block">
              {config.description}
            </Typography>
          )}
        </div>
      )}
    </div>
  );
}

function RealtimeToastListener() {
  const { addToast } = useToast();
  const t = useTranslations('realtime');
  const user = useAppSelector((s) => s.auth.user);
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
    }
  });

  return null;
}

/* ── Profile dropdown ── */

function ProfileDropdown({
  userName,
  userEmail,
  initials,
  onLogout,
  dark = false,
}: {
  userName: string;
  userEmail: string;
  initials: string;
  onLogout: () => void;
  dark?: boolean;
}) {
  const t = useTranslations('common.nav');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        className={cn(
          'flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors duration-200',
          dark ? 'hover:bg-white/15' : 'hover:bg-slate-100',
        )}
      >
        <span className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
          dark ? 'bg-white/20 text-white' : 'bg-accent-100 text-accent-700',
        )}>
          {initials}
        </span>
        <ChevronDown className={cn(
          'h-3.5 w-3.5 transition-transform duration-200',
          dark ? 'text-white/50' : 'text-slate-400',
          open && 'rotate-180',
        )} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-56 animate-fade-in-up rounded-xl border border-slate-100 bg-white py-1 shadow-raised">
          {/* User info */}
          <div className="border-b border-slate-100 px-4 py-3">
            <Typography variant="bodySm" className="font-semibold text-slate-900 truncate">{userName}</Typography>
            {userEmail && (
              <Typography variant="bodyXs" className="mt-0.5 text-slate-400 truncate">{userEmail}</Typography>
            )}
          </div>

          {/* Menu items */}
          <div className="py-1">
            <Link
              href="/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm text-slate-600 transition-colors duration-150 hover:bg-slate-50 hover:text-slate-900"
            >
              <User className="h-4 w-4 text-slate-400" />
              {t('profile')}
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-slate-600 transition-colors duration-150 hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4 text-slate-400" />
              {t('signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Email verification banner ── */

function VerificationBanner() {
  const t = useTranslations('common');
  const [resend, { isLoading, isSuccess }] = useResendVerificationMutation();
  const email = useAppSelector((s) => s.auth.user?.email);

  return (
    <div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 md:px-6">
      <div className="flex items-center gap-2 text-sm text-amber-800">
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <Typography variant="bodySm">{t('verifyBanner')}</Typography>
      </div>
      {email && (
        <button
          type="button"
          disabled={isLoading || isSuccess}
          onClick={() => void resend({ email })}
          className="shrink-0 rounded-lg bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-200 disabled:opacity-50"
        >
          {isSuccess ? t('sent') : isLoading ? t('sending') : t('resendEmail')}
        </button>
      )}
    </div>
  );
}

/* ── Main shell ── */

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('common.nav');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const user = useAppSelector((s) => s.auth.user);
  const { logout } = useAuth();

  const userName = user?.name ?? '';
  const userEmail = user?.email ?? '';

  const [collapsed, setCollapsed] = useState(false);

  // Sync from localStorage after hydration to avoid server/client mismatch
  useEffect(() => {
    setCollapsed(localStorage.getItem('sidebar-collapsed') === 'true');
  }, []);

  // S19.11: Register service worker for push notifications
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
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
    <ToastProvider>
    <PageHeaderProvider>
    <RealtimeToastListener />
    <div className="flex h-screen">
      {/* ── Desktop sidebar — dark emerald ── */}
      <nav
        className={cn(
          'hidden flex-col bg-gradient-to-b from-accent-800 via-accent-900 to-[#032d1e] md:flex transition-all duration-300',
          collapsed ? 'w-20' : 'w-64',
        )}
        aria-label="Main"
      >
        {/* Sidebar header — logo only */}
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
            const active = isActive(item.href);
            const link = (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                  collapsed && 'justify-center px-2',
                  active
                    ? 'bg-white/15 text-white'
                    : 'text-emerald-200/70 hover:bg-white/10 hover:text-white',
                )}
              >
                {item.icon}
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
            className="flex w-full items-center justify-center gap-2 rounded-xl px-2 py-2 text-sm text-emerald-300/50 transition-colors duration-200 hover:bg-white/10 hover:text-emerald-200"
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

      <div className="flex flex-1 flex-col overflow-hidden">
        {/* ── Desktop top header ── */}
        <header className="hidden h-16 shrink-0 items-center justify-between border-b border-slate-100 bg-white px-6 md:flex">
          {/* Left: page title */}
          <PageTitle />

          {/* Right: search + notification + profile */}
          <div className="flex items-center gap-1">
            <SearchTrigger onClick={togglePalette} />
            <NotificationBell />
            <div className="ml-2">
              <ProfileDropdown
                userName={userName}
                userEmail={userEmail}
                initials={initials}
                onLogout={() => void logout()}
              />
            </div>
          </div>
        </header>

        {/* ── Mobile top bar ── */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-100 bg-white px-4 md:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-accent-500 to-accent-600 text-xs font-bold text-white">
              S
            </span>
            <Typography variant="h5" className="text-gradient-primary">Salesler</Typography>
          </Link>
          <div className="flex items-center gap-1">
            <SearchTrigger onClick={togglePalette} />
            <NotificationBell />
            <ProfileDropdown
              userName={userName}
              userEmail={userEmail}
              initials={initials}
              onLogout={() => void logout()}
            />
          </div>
        </header>

        {/* Email verification banner */}
        {user && user.emailVerified === false && <VerificationBanner />}

        {/* Main content — entrance animation keyed by pathname */}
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
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-100 bg-white md:hidden"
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
    </PageHeaderProvider>
    </ToastProvider>
  );
}
