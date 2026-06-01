'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Typography from '@/components/Typography';
import { cn } from '@/lib/cn';

const NAV_ITEMS = [
  { key: 'workspace', href: '/settings/workspace' },
  { key: 'brandVoice', href: '/settings/brand-voice' },
  { key: 'team', href: '/settings/team' },
  { key: 'integrations', href: '/settings/integrations' },
  { key: 'apiKeys', href: '/settings/api-keys' },
  { key: 'billing', href: '/settings/billing' },
  { key: 'notifications', href: '/settings/notifications' },
  { key: 'auditLog', href: '/settings/audit-log' },
] as const;

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('settings');

  return (
    <div className="flex flex-1">
      {/* Settings sub-nav — desktop sidebar */}
      <nav
        className="hidden w-52 flex-col border-r border-slate-200 bg-white p-4 md:flex"
        aria-label="Settings"
      >
        <Typography variant="h4" className="mb-4 px-2">
          {t('title')}
        </Typography>
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ key, href }) => {
            const active = pathname === href;
            return (
              <li key={key}>
                <Link
                  href={href}
                  className={cn(
                    'block rounded-lg px-3 py-2 text-sm transition-colors',
                    active
                      ? 'bg-accent-50 font-medium text-accent-700'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                  )}
                >
                  {t(`${key}.title`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Settings sub-nav — mobile top scroll */}
      <div className="flex flex-1 flex-col">
        <nav className="flex gap-1 border-b border-slate-200 bg-white px-4 py-2 md:hidden">
          {NAV_ITEMS.map(({ key, href }) => {
            const active = pathname === href;
            return (
              <Link
                key={key}
                href={href}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm transition-colors',
                  active
                    ? 'bg-accent-50 font-medium text-accent-700'
                    : 'text-slate-600 hover:bg-slate-50',
                )}
              >
                {t(`${key}.title`)}
              </Link>
            );
          })}
        </nav>

        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
