'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import { useRealtime } from '@/hooks/useRealtime';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import { NOTIFICATION_TYPE_ICONS } from '@/constants/notificationIcons';

interface NotificationItem {
  notificationId: string;
  type: string;
  title: string;
  body: string;
  linkUrl?: string;
  read: boolean;
  createdAt: string;
}

function useTimeFormatter() {
  const t = useTranslations('settings.notifications.page');
  return (dateStr: string): string => {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diffMs = now - then;
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 1) return t('justNow');
    if (diffMin < 60) return t('minutesAgo', { count: diffMin });
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return t('hoursAgo', { count: diffHr });
    const diffDay = Math.floor(diffHr / 24);
    return t('daysAgo', { count: diffDay });
  };
}

export default function NotificationsPage() {
  const t = useTranslations('settings.notifications.page');
  const formatTime = useTimeFormatter();
  const [tab, setTab] = useState<'all' | 'unread'>('unread');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const user = getUser();

  const fetchNotifications = useCallback(async (nextCursor?: string) => {
    const isMore = !!nextCursor;
    if (isMore) setLoadingMore(true);
    else setLoading(true);

    try {
      const url = nextCursor
        ? `/notifications?limit=20&cursor=${nextCursor}`
        : '/notifications?limit=20';
      const res = await apiClient.get<{
        notifications: NotificationItem[];
        nextCursor: string | null;
      }>(url);

      setNotifications((prev) =>
        isMore ? [...prev, ...res.notifications] : res.notifications,
      );
      setCursor(res.nextCursor);
    } catch {
      // Silently fail
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Listen for new notifications
  useRealtime(
    user?.workspaceId ? `user:${user.id}` : [],
    useCallback((msg) => {
      if (msg.type === 'notification.created') {
        const notif = msg.notification as NotificationItem;
        setNotifications((prev) => [{ ...notif, read: false }, ...prev]);
      }
    }, []),
  );

  const handleMarkAllRead = async () => {
    try {
      await apiClient.post('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // Silently fail
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await apiClient.post(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.notificationId === id ? { ...n, read: true } : n)),
      );
    } catch {
      // Silently fail
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const displayed = tab === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <section className="mx-auto max-w-2xl p-6">
      <header className="mb-4 flex items-center justify-between">
        <Typography variant="h2">{t('title')}</Typography>
        {unreadCount > 0 && (
          <Button size="sm" variant="secondary" onClick={handleMarkAllRead}>
            {t('markAllRead')}
          </Button>
        )}
      </header>

      {/* All / Unread tabs */}
      <nav className="mb-4 flex gap-1 border-b border-slate-200" aria-label="Filter">
        {(['all', 'unread'] as const).map((key) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              tab === key
                ? 'border-accent-500 text-accent-600'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            {t(key === 'all' ? 'tabAll' : 'tabUnread')}
          </button>
        ))}
      </nav>

      {loading && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="animate-pulse rounded-lg border border-slate-200 p-4">
              <div className="h-4 w-48 rounded bg-slate-100" />
              <div className="mt-2 h-3 w-64 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {!loading && displayed.length === 0 && (
        <div className="rounded-lg border border-slate-200 px-6 py-16 text-center">
          <Typography variant="h4" className="text-slate-500">
            {t('empty')}
          </Typography>
          <Typography variant="bodySm" className="mt-2 text-slate-400">
            {t('emptyDescription')}
          </Typography>
        </div>
      )}

      {!loading && displayed.length > 0 && (
        <ul className="space-y-2">
          {displayed.map((notif) => (
            <li key={notif.notificationId}>
              <NotificationRow
                notification={notif}
                onRead={handleMarkRead}
                formatTime={formatTime}
              />
            </li>
          ))}
        </ul>
      )}

      {cursor && tab === 'all' && (
        <div className="mt-6 text-center">
          <Button
            size="sm"
            variant="secondary"
            loading={loadingMore}
            onClick={() => fetchNotifications(cursor)}
          >
            {t('loadMore')}
          </Button>
        </div>
      )}
    </section>
  );
}

function NotificationRow({
  notification,
  onRead,
  formatTime,
}: {
  notification: NotificationItem;
  onRead: (id: string) => void;
  formatTime: (d: string) => string;
}) {
  const handleClick = () => {
    if (!notification.read) onRead(notification.notificationId);
  };

  const icon = NOTIFICATION_TYPE_ICONS[notification.type] ?? NOTIFICATION_TYPE_ICONS.default;

  const inner = (
    <div
      className={`flex items-start gap-3 rounded-lg border p-4 transition-colors hover:bg-slate-50 ${
        !notification.read
          ? 'border-accent-200 bg-accent-50/30'
          : 'border-slate-200'
      }`}
    >
      <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: icon.bg }}>
        <svg className="h-4 w-4" style={{ color: icon.fg }} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d={icon.path} />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <Typography variant="bodySm" className="font-medium text-slate-800">
          {notification.title}
        </Typography>
        <Typography variant="bodyXs" className="mt-0.5 text-slate-500">
          {notification.body}
        </Typography>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">
        <Typography variant="bodyXs" className="text-slate-400">
          {formatTime(notification.createdAt)}
        </Typography>
        {!notification.read && (
          <span className="h-2 w-2 rounded-full bg-accent-500" />
        )}
      </div>
    </div>
  );

  if (notification.linkUrl) {
    return (
      <Link href={notification.linkUrl} onClick={handleClick}>
        {inner}
      </Link>
    );
  }

  return (
    <button onClick={handleClick} className="w-full text-left">
      {inner}
    </button>
  );
}
