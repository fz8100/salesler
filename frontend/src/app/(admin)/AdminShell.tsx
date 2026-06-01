'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';

const NAV_ITEMS = [
  { key: 'overview', href: '/admin' },
  { key: 'workspaces', href: '/admin/workspaces' },
  { key: 'users', href: '/admin/users' },
  { key: 'audit', href: '/admin/audit' },
  { key: 'settings', href: '/admin/settings' },
] as const;

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations('admin.nav');
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href === '/admin') return pathname === '/admin';
    return pathname.startsWith(href);
  };

  return (
    <div className="flex h-screen">
      {/* Sidebar — hidden on mobile, shown on md+ */}
      <nav
        className="hidden w-56 flex-col border-r border-slate-200 bg-slate-900 md:flex"
        aria-label={t('title')}
      >
        <header className="flex h-14 items-center border-b border-slate-800 px-4">
          <Link href="/admin" className="flex items-center gap-2">
            <Typography variant="h4" className="text-white">
              {t('title')}
            </Typography>
          </Link>
        </header>
        <ul className="flex-1 space-y-1 overflow-y-auto p-2">
          {NAV_ITEMS.map((item) => (
            <li key={item.key}>
              <Link
                href={item.href}
                className={`block rounded-md px-3 py-2 text-sm transition-colors ${
                  isActive(item.href)
                    ? 'bg-slate-800 font-medium text-white'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {t(item.key)}
              </Link>
            </li>
          ))}
        </ul>
        <footer className="border-t border-slate-800 p-3">
          <Link
            href="/dashboard"
            className="block rounded-md px-3 py-2 text-sm text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            &larr; {t('backToApp')}
          </Link>
        </footer>
      </nav>

      {/* Mobile header */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center gap-4 border-b border-slate-200 px-4 md:hidden">
          <Typography variant="h4">{t('title')}</Typography>
          <nav className="flex gap-2 overflow-x-auto" aria-label={t('title')}>
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className={`shrink-0 rounded-md px-2 py-1 text-xs font-medium ${
                  isActive(item.href)
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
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
