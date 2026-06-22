'use client';

import Link from 'next/link';
import Typography from './Typography';
import { cn } from '@/lib/cn';

import { Bell, Mail, DollarSign, FileText, Users, Settings } from 'lucide-react';

interface NotificationData {
  notificationId: string;
  type: string;
  title: string;
  body: string;
  linkUrl?: string;
  read: boolean;
  createdAt: string;
}

export type { NotificationData };

const typeIconBg: Record<string, string> = {
  deal: 'icon-bg-emerald',
  deal_stage_changed: 'icon-bg-emerald',
  deal_won: 'icon-bg-emerald',
  deal_lost: 'icon-bg-emerald',
  email: 'icon-bg-blue',
  email_received: 'icon-bg-blue',
  proposal: 'icon-bg-purple',
  proposal_viewed: 'icon-bg-purple',
  proposal_signed: 'icon-bg-purple',
  proposal_declined: 'icon-bg-purple',
  team: 'icon-bg-amber',
  member_joined: 'icon-bg-amber',
  member_removed: 'icon-bg-amber',
  billing: 'icon-bg-rose',
  billing_payment_failed: 'icon-bg-rose',
  system: 'icon-bg-blue',
};

const typeIcons: Record<string, React.ReactNode> = {
  deal: <DollarSign className="h-4 w-4" />,
  deal_stage_changed: <DollarSign className="h-4 w-4" />,
  deal_won: <DollarSign className="h-4 w-4" />,
  deal_lost: <DollarSign className="h-4 w-4" />,
  email: <Mail className="h-4 w-4" />,
  email_received: <Mail className="h-4 w-4" />,
  proposal: <FileText className="h-4 w-4" />,
  proposal_viewed: <FileText className="h-4 w-4" />,
  proposal_signed: <FileText className="h-4 w-4" />,
  proposal_declined: <FileText className="h-4 w-4" />,
  team: <Users className="h-4 w-4" />,
  member_joined: <Users className="h-4 w-4" />,
  member_removed: <Users className="h-4 w-4" />,
  billing: <DollarSign className="h-4 w-4" />,
  billing_payment_failed: <DollarSign className="h-4 w-4" />,
  system: <Settings className="h-4 w-4" />,
  default: <Bell className="h-4 w-4" />,
};

export default function NotificationItem({
  notification,
  onRead,
  onClose,
  formatTime,
}: {
  notification: NotificationData;
  onRead: (id: string) => void;
  onClose: () => void;
  formatTime: (d: string) => string;
}) {
  const handleClick = () => {
    if (!notification.read) onRead(notification.notificationId);
    onClose();
  };

  const typeCategory = notification.type.split('_')[0];
  const bgClass = typeIconBg[notification.type] ?? typeIconBg[typeCategory] ?? 'icon-bg-blue';
  const iconNode = typeIcons[notification.type] ?? typeIcons[typeCategory] ?? typeIcons.default;

  const content = (
    <div
      className={cn(
        'flex gap-3 px-4 py-3 transition-colors duration-200 hover:bg-neutral-50',
        !notification.read && 'bg-primary-50/40',
      )}
    >
      <span className={cn('mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full', bgClass)}>
        {iconNode}
      </span>
      <div className="min-w-0 flex-1">
        <Typography variant="bodySm" className="font-medium text-neutral-800">
          {notification.title}
        </Typography>
        <Typography variant="bodyXs" className="mt-0.5 text-neutral-500" truncate>
          {notification.body}
        </Typography>
        <Typography variant="bodyXs" className="mt-1 text-neutral-400">
          {formatTime(notification.createdAt)}
        </Typography>
      </div>
      {!notification.read && (
        <span className="mt-2 h-2 w-2 flex-shrink-0 rounded-full bg-primary-500" />
      )}
    </div>
  );

  // L-17: Only render as Link if linkUrl is a safe relative path (starts with /)
  // to prevent open redirect attacks via absolute or protocol-relative URLs
  if (notification.linkUrl && notification.linkUrl.startsWith('/')) {
    return (
      <Link href={notification.linkUrl} onClick={handleClick}>
        {content}
      </Link>
    );
  }

  return (
    <button onClick={handleClick} className="w-full text-left">
      {content}
    </button>
  );
}
