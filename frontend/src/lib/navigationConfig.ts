import type { ComponentType } from 'react';
import {
  LayoutDashboard,
  GitBranch,
  FileText,
  Mail,
  Users,
  Settings,
} from 'lucide-react';

export interface NavItem {
  href: string;
  labelKey: string;
  Icon: ComponentType<{ className?: string }>;
}

export const navItems: NavItem[] = [
  { href: '/dashboard', labelKey: 'dashboard', Icon: LayoutDashboard },
  { href: '/pipeline', labelKey: 'pipeline', Icon: GitBranch },
  { href: '/proposals', labelKey: 'proposals', Icon: FileText },
  { href: '/inbox', labelKey: 'inbox', Icon: Mail },
  { href: '/contacts', labelKey: 'contacts', Icon: Users },
  { href: '/settings', labelKey: 'settings', Icon: Settings },
];

export function isNavActive(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname.startsWith(href);
}

export function deriveNavLabel(pathname: string, items: NavItem[]): string | undefined {
  const exact = items.find((i) => i.href === pathname);
  if (exact) return exact.labelKey;
  const prefix = items
    .filter((i) => i.href !== '/')
    .sort((a, b) => b.href.length - a.href.length)
    .find((i) => pathname.startsWith(i.href));
  if (prefix) return prefix.labelKey;
  if (pathname.startsWith('/deals')) return 'pipeline';
  return undefined;
}
