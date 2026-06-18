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
import { ChevronDown, ChevronLeft, LogOut, User } from 'lucide-react';
import { navItems, deriveNavLabel } from '@/lib/navigationConfig';

/* ── Page title in top header ── */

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
          {/* Breadcrumbs for deep paths */}
          {(() => {
            const segments = pathname.split('/').filter(Boolean);
            if (segments.length > 1) {
              // Derive breadcrumb labels
              const crumbs: { label: string; href: string }[] = [];
              for (let i = 0; i < segments.length; i++) {
                const seg = segments[i];
                const href = '/' + segments.slice(0, i + 1).join('/');
                const isLast = i === segments.length - 1;
                // Check if segment looks like an ID (uuid or hash)
                const isId = /^[a-f0-9]{8,}/i.test(seg) || seg.length > 20;
                if (isLast && isId) {
                  crumbs.push({ label: 'Detail', href });
                } else {
                  crumbs.push({ label: seg.charAt(0).toUpperCase() + seg.slice(1), href });
                }
              }
              return (
                <Typography variant="bodyXs" className="mb-0.5 text-slate-400">
                  {crumbs.map((crumb, idx) => (
                    <span key={crumb.href}>
                      {idx > 0 && <span className="mx-1">›</span>}
                      <Link href={crumb.href} className="hover:text-slate-600 transition-colors">{crumb.label}</Link>
                    </span>
                  ))}
                </Typography>
              );
            }
            return null;
          })()}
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

/* ── Top header bar ── */

interface TopHeaderProps {
  togglePalette: () => void;
  userName: string;
  userEmail: string;
  initials: string;
  onLogout: () => void;
}

export default function TopHeader({ togglePalette, userName, userEmail, initials, onLogout }: TopHeaderProps) {
  return (
    <>
      {/* Desktop top header */}
      <header className="hidden h-14 shrink-0 items-center justify-between border-b border-slate-100 bg-white/80 backdrop-blur-md px-6 md:flex">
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
              onLogout={onLogout}
            />
          </div>
        </div>
      </header>

      {/* Mobile top bar */}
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
            onLogout={onLogout}
          />
        </div>
      </header>
    </>
  );
}
