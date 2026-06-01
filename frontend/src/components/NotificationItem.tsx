'use client';

import Link from 'next/link';
import Typography from './Typography';
import { NOTIFICATION_TYPE_ICONS } from '@/constants/notificationIcons';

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

  const icon = NOTIFICATION_TYPE_ICONS[notification.type] ?? NOTIFICATION_TYPE_ICONS.default;

  const content = (
    <div
      className={`flex gap-3 px-4 py-3 transition-colors hover:bg-slate-50 ${
        !notification.read ? 'bg-accent-50/40' : ''
      }`}
    >
      <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: icon.bg }}>
        <svg className="h-4 w-4" style={{ color: icon.fg }} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d={icon.path} />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <Typography variant="bodySm" className="font-medium text-slate-800">
          {notification.title}
        </Typography>
        <Typography variant="bodyXs" className="mt-0.5 text-slate-500" truncate>
          {notification.body}
        </Typography>
        <Typography variant="bodyXs" className="mt-1 text-slate-500">
          {formatTime(notification.createdAt)}
        </Typography>
      </div>
      {!notification.read && (
        <span className="mt-2 h-2 w-2 flex-shrink-0 rounded-full bg-accent-500" />
      )}
    </div>
  );

  if (notification.linkUrl) {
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
