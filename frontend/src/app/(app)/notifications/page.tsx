'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useRealtime } from '@/hooks/useRealtime';
import { useSetPageHeader } from '@/contexts/PageHeaderContext';
import {
  useListNotificationsQuery,
  useLazyListNotificationsQuery,
  useMarkReadMutation,
  useMarkAllReadMutation,
} from '@/store/api/notificationsApi';
import { notificationsApi } from '@/store/api/notificationsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import Typography from '@/components/Typography';
import Button from '@/components/Button';
import Tabs from '@/components/Tabs';
import EmptyState from '@/components/EmptyState';
import { NOTIFICATION_TYPE_ICONS } from '@/constants/notificationIcons';
import { Bell, BellOff, CheckCheck } from 'lucide-react';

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
  useSetPageHeader({ title: 'Notifications' });
  const formatTime = useTimeFormatter();
  const dispatch = useAppDispatch();
  const [tab, setTab] = useState<'all' | 'unread'>('unread');
  const [extraNotifications, setExtraNotifications] = useState<NotificationItem[]>([]);
  const [loadMoreCursor, setLoadMoreCursor] = useState<string | null>(null);

  // L-19: Clear accumulated state when switching between all/unread tabs
  const handleTabChange = (newTab: 'all' | 'unread') => {
    setTab(newTab);
    setExtraNotifications([]);
    setLoadMoreCursor(null);
  };
  const user = useAppSelector((s) => s.auth.user);

  const { data, isLoading: loading } = useListNotificationsQuery({ limit: 20 });
  const [triggerLoadMore, { isFetching: loadingMore }] = useLazyListNotificationsQuery();
  const [markRead] = useMarkReadMutation();
  const [markAllRead] = useMarkAllReadMutation();

  // S19.09: Use notificationId and linkUrl from backend
  const baseNotifications: NotificationItem[] = (data?.notifications ?? []).map((n) => ({
    notificationId: n.notificationId,
    type: n.type,
    title: n.title,
    body: n.body,
    linkUrl: n.linkUrl,
    read: n.read,
    createdAt: n.createdAt,
  }));

  const notifications: NotificationItem[] = [...baseNotifications, ...extraNotifications];
  const cursor = loadMoreCursor ?? data?.nextCursor ?? null;

  // Listen for new notifications
  useRealtime(
    user?.workspaceId ? `user:${user.id}` : [],
    (msg) => {
      if (msg.type === 'notification.created') {
        dispatch(notificationsApi.util.invalidateTags(['Notifications', 'UnreadCount']));
      }
    },
  );

  const handleMarkAllRead = async () => {
    await markAllRead().catch(() => {});
  };

  const handleMarkRead = async (id: string) => {
    await markRead(id).catch(() => {});
  };

  const handleLoadMore = async () => {
    if (!cursor) return;
    const result = await triggerLoadMore({ cursor, limit: 20 });
    if (result.data) {
      const newNotifs: NotificationItem[] = result.data.notifications.map((n) => ({
        notificationId: n.notificationId,
        type: n.type,
        title: n.title,
        body: n.body,
        linkUrl: n.linkUrl,
        read: n.read,
        createdAt: n.createdAt,
      }));
      setExtraNotifications((prev) => [...prev, ...newNotifs]);
      setLoadMoreCursor(result.data.nextCursor);
    }
  };

  const unreadCount = notifications.filter((n) => !n.read).length;
  const displayed = tab === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const tabItems = [
    { label: t('tabAll'), value: 'all' as const },
    { label: t('tabUnread'), value: 'unread' as const, badge: unreadCount > 0 ? String(unreadCount) : undefined },
  ];

  return (
    <section className="mx-auto max-w-2xl p-6">
      {unreadCount > 0 && (
        <div className="mb-4 flex justify-end">
          <Button size="sm" variant="ghost" iconLeft={<CheckCheck className="h-4 w-4" />} onClick={handleMarkAllRead}>
            {t('markAllRead')}
          </Button>
        </div>
      )}

      {/* All / Unread tabs */}
      <div className="mb-4">
        <Tabs
          tabs={tabItems}
          value={tab}
          onChange={(v) => handleTabChange(v as 'all' | 'unread')}
          variant="underline"
        />
      </div>

      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-xl border-2 border-neutral-200 p-4">
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 animate-shimmer rounded-full bg-neutral-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-48 animate-shimmer rounded-lg bg-neutral-100" />
                  <div className="h-3 w-64 animate-shimmer rounded-lg bg-neutral-100" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && displayed.length === 0 && (
        <EmptyState
          icon={tab === 'unread' ? <BellOff className="h-8 w-8" /> : <Bell className="h-8 w-8" />}
          title={t('empty')}
          description={t('emptyDescription')}
        />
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
            variant="ghost"
            loading={loadingMore}
            onClick={handleLoadMore}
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
      className={`flex items-start gap-3 rounded-xl border-2 p-4 transition-all duration-200 hover:bg-neutral-50 hover:shadow-sm ${
        !notification.read
          ? 'border-primary-200 bg-primary-50/30'
          : 'border-neutral-200'
      }`}
    >
      <span className="icon-bg mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: icon.bg }}>
        <svg className="h-4 w-4" style={{ color: icon.fg }} fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d={icon.path} />
        </svg>
      </span>
      <div className="min-w-0 flex-1">
        <Typography variant="bodySm" className="font-medium text-neutral-800">
          {notification.title}
        </Typography>
        <Typography variant="bodyXs" className="mt-0.5 text-neutral-500">
          {notification.body}
        </Typography>
      </div>
      <div className="flex flex-shrink-0 items-center gap-2">
        <Typography variant="bodyXs" className="text-neutral-400">
          {formatTime(notification.createdAt)}
        </Typography>
        {!notification.read && (
          <span className="h-2.5 w-2.5 rounded-full bg-primary-500 shadow-sm" />
        )}
      </div>
    </div>
  );

  if (notification.linkUrl && notification.linkUrl.startsWith('/')) {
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
