'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import { cn } from '@/lib/cn';
import Typography from '@/components/Typography';
import {
  Building2,
  Paintbrush,
  Users,
  Plug,
  Key,
  CreditCard,
  Bell,
  ScrollText,
  GitBranch,
} from 'lucide-react';

const NAV_ITEMS = [
  { key: 'workspace', href: '/settings/workspace', icon: <Building2 className="h-4 w-4" /> },
  { key: 'pipeline', href: '/settings/pipeline', icon: <GitBranch className="h-4 w-4" /> },
  { key: 'brandVoice', href: '/settings/brand-voice', icon: <Paintbrush className="h-4 w-4" /> },
  { key: 'team', href: '/settings/team', icon: <Users className="h-4 w-4" /> },
  { key: 'integrations', href: '/settings/integrations', icon: <Plug className="h-4 w-4" /> },
  { key: 'apiKeys', href: '/settings/api-keys', icon: <Key className="h-4 w-4" /> },
  { key: 'billing', href: '/settings/billing', icon: <CreditCard className="h-4 w-4" /> },
  { key: 'notifications', href: '/settings/notifications', icon: <Bell className="h-4 w-4" /> },
  { key: 'auditLog', href: '/settings/audit-log', icon: <ScrollText className="h-4 w-4" /> },
] as const;

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const t = useTranslations('settings');
  useSetPageHeader({ title: t('title') });

  return (
    <div className="flex h-full min-h-0 flex-1">
      {/* Settings sub-nav — desktop sidebar, fixed full height */}
      <nav
        className="hidden w-56 shrink-0 flex-col overflow-y-auto border-r border-neutral-100 bg-white p-4 md:flex"
        aria-label={t('settingsNav')}
      >
        <ul className="space-y-1">
          {NAV_ITEMS.map(({ key, href, icon }) => {
            const active = pathname === href;
            return (
              <li key={key}>
                <Link
                  href={href}
                  className={cn(
                    'group relative flex items-center gap-2.5 rounded-full px-3 py-2 text-sm transition-colors duration-200',
                    active
                      ? 'bg-primary-50 font-medium text-primary-700'
                      : 'text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900',
                  )}
                >
                  {active && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-primary-500" />
                  )}
                  <Typography variant="bodySm" className={cn(active ? 'text-primary-600' : 'text-neutral-400 group-hover:text-neutral-600')}>
                    {icon}
                  </Typography>
                  {t(`${key}.title`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Settings sub-nav — mobile horizontal pills */}
      <div className="flex min-h-0 flex-1 flex-col">
        <nav className="flex gap-1 overflow-x-auto scrollbar-hide border-b border-neutral-200 bg-white px-4 py-2 md:hidden">
          {NAV_ITEMS.map(({ key, href, icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={key}
                href={href}
                className={cn(
                  'flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition-colors duration-200',
                  active
                    ? 'bg-white text-primary-600 shadow-sm font-medium'
                    : 'text-neutral-600 hover:bg-neutral-50',
                )}
              >
                {icon}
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
