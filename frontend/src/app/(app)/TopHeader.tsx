'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { usePageHeader } from '@/contexts/PageHeaderContext';
import Tabs from '@/components/Tabs';
import Typography from '@/components/Typography';
import NotificationBell from '@/components/NotificationBell';
import SearchTrigger from '@/components/SearchTrigger';
import { ChevronDown, ChevronLeft, LogOut, Settings, Sun, Moon } from 'lucide-react';
import { navItems, deriveNavLabel } from '@/lib/navigationConfig';

/* ── Page title in top header ── */

function PageTitle() {
  const { config } = usePageHeader();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('common.nav');

  const hasTabs = config.tabs && config.tabs.length > 0 && config.activeTab && config.onTabChange;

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
          className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition-colors hover:bg-neutral-100 hover:text-neutral-600"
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
            variant="h1"
            className="truncate text-[24px] font-semibold text-neutral-900"
          >
            {title}
          </Typography>
          {config.description && (
            <Typography variant="bodyXs" className="hidden truncate text-neutral-500 sm:block">
              {config.description}
            </Typography>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Profile dropdown ── */

function ProfileDropdown({
  userName,
  userEmail,
  initials,
  onLogout,
  onToggleTheme,
  isDark,
}: {
  userName: string;
  userEmail: string;
  initials: string;
  onLogout: () => void;
  onToggleTheme?: () => void;
  isDark?: boolean;
}) {
  const t = useTranslations('common.nav');
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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
        className="flex items-center gap-2 rounded-full px-2 py-1.5 transition-colors duration-200 hover:bg-neutral-100"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-primary-700 text-xs font-semibold">
          {initials}
        </span>
        <ChevronDown className={cn(
          'h-3.5 w-3.5 text-neutral-400 transition-transform duration-200',
          open && 'rotate-180',
        )} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-56 animate-fade-in-up rounded-2xl border border-neutral-100 bg-white py-1 shadow-modal">
          <div className="border-b border-neutral-100 px-4 py-3">
            <Typography variant="bodySm" className="font-semibold text-neutral-900 truncate">{userName}</Typography>
            {userEmail && (
              <Typography variant="bodyXs" className="mt-0.5 text-neutral-400 truncate">{userEmail}</Typography>
            )}
          </div>

          <div className="py-1">
            <Link
              href="/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm text-neutral-600 transition-colors duration-150 hover:bg-neutral-50 hover:text-neutral-900"
            >
              <Settings className="h-4 w-4 text-neutral-400" />
              {t('profile')}
            </Link>
            {onToggleTheme && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onToggleTheme();
                }}
                className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-neutral-600 transition-colors duration-150 hover:bg-neutral-50 hover:text-neutral-900"
              >
                {isDark ? (
                  <Sun className="h-4 w-4 text-neutral-400" />
                ) : (
                  <Moon className="h-4 w-4 text-neutral-400" />
                )}
                {isDark ? t('lightMode') : t('darkMode')}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-neutral-600 transition-colors duration-150 hover:bg-red-50 hover:text-danger"
            >
              <LogOut className="h-4 w-4 text-neutral-400" />
              {t('signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Top header bar ── */

interface TopHeaderProps {
  togglePalette: () => void;
  userName: string;
  userEmail: string;
  initials: string;
  onLogout: () => void;
  onToggleTheme?: () => void;
  isDark?: boolean;
}

export default function TopHeader({ togglePalette, userName, userEmail, initials, onLogout, onToggleTheme, isDark }: TopHeaderProps) {
  return (
    <>
      {/* Desktop top header */}
      <header className="hidden h-16 shrink-0 items-center justify-between border-b border-neutral-100 bg-white px-6 md:flex">
        <PageTitle />

        <div className="flex items-center gap-2">
          {/* Pill search bar */}
          <SearchTrigger onClick={togglePalette} />
          <NotificationBell />
          <div className="ml-1">
            <ProfileDropdown
              userName={userName}
              userEmail={userEmail}
              initials={initials}
              onLogout={onLogout}
              onToggleTheme={onToggleTheme}
              isDark={isDark}
            />
          </div>
        </div>
      </header>

      {/* Mobile top bar */}
      <header className="flex h-14 shrink-0 items-center justify-between px-4 md:hidden bg-white border-b border-neutral-100">
        <Link href="/dashboard" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-500 text-xs font-bold text-white">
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
            onLogout={onLogout}
            onToggleTheme={onToggleTheme}
            isDark={isDark}
          />
        </div>
      </header>
    </>
  );
}
