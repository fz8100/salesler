'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { cn } from '@/lib/cn';
import { useRealtime } from '@/hooks/useRealtime';
import {
  useListNotificationsQuery,
  useGetUnreadCountQuery,
  useGetPreferencesQuery,
  useMarkReadMutation,
  useMarkAllReadMutation,
} from '@/store/api/notificationsApi';
import { notificationsApi } from '@/store/api/notificationsApi';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import Typography from './Typography';
import Badge from './Badge';
import NotificationItem from './NotificationItem';
import type { NotificationData } from './NotificationItem';
import { Bell } from 'lucide-react';

function useTimeFormatter() {
  const tp = useTranslations('settings.notifications.page');
  return (dateStr: string): string => {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diffMs = now - then;
    const diffMin = Math.floor(diffMs / 60_000);
    if (diffMin < 1) return tp('justNow');
    if (diffMin < 60) return tp('minutesAgo', { count: diffMin });
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return tp('hoursAgo', { count: diffHr });
    const diffDay = Math.floor(diffHr / 24);
    return tp('daysAgo', { count: diffDay });
  };
}

let notifAudio: HTMLAudioElement | null = null;
function playNotificationSound(): void {
  if (typeof window === 'undefined') return;
  if (!notifAudio) notifAudio = new Audio('/sounds/notification.mp3');
  notifAudio.currentTime = 0;
  notifAudio.play().catch(() => {});
}

export default function NotificationBell({ dark = false }: { dark?: boolean } = {}) {
  const t = useTranslations('settings.notifications.bell');
  const formatTime = useTimeFormatter();
  const dispatch = useAppDispatch();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread'>('unread');
  const panelRef = useRef<HTMLDivElement>(null);
  const soundEnabledRef = useRef(false);
  const user = useAppSelector((s) => s.auth.user);

  const { data: notifData, isLoading: loading } = useListNotificationsQuery(
    { limit: 10 },
    { skip: !open },
  );
  const { data: unreadData } = useGetUnreadCountQuery();
  const { data: prefsData } = useGetPreferencesQuery();
  const [markRead] = useMarkReadMutation();
  const [markAllRead] = useMarkAllReadMutation();

  // S19.09: Use notificationId from backend (not id)
  const notifications: NotificationData[] = (notifData?.notifications ?? []).map((n) => ({
    notificationId: n.notificationId,
    type: n.type,
    title: n.title,
    body: n.body,
    read: n.read,
    linkUrl: n.linkUrl,
    createdAt: n.createdAt,
  }));

  const unreadCount = unreadData?.count ?? 0;

  // Keep sound ref up to date
  useEffect(() => {
    if (prefsData) {
      soundEnabledRef.current = prefsData.sound;
    }
  }, [prefsData]);

  useRealtime(
    user?.workspaceId ? `user:${user.id}` : [],
    (msg) => {
      if (msg.type === 'notification.created') {
        const notif = msg.notification as NotificationData;
        toast(notif.title, { description: notif.body });
        if (soundEnabledRef.current) playNotificationSound();
        dispatch(notificationsApi.util.invalidateTags(['Notifications', 'UnreadCount']));
      }
    },
  );

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const handleOpen = () => {
    setOpen((prev) => !prev);
  };

  const handleMarkAllRead = async () => {
    await markAllRead().catch(() => {});
  };

  const handleMarkRead = async (id: string) => {
    await markRead(id).catch(() => {});
  };

  const displayed = tab === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={handleOpen}
        className={cn(
          'relative min-h-11 min-w-11 rounded-lg p-1.5 transition-colors duration-200',
          dark
            ? 'text-white/80 hover:bg-white/15 hover:text-white'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-700',
        )}
        aria-label={t('title')}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5">
            <Badge variant="danger" size="sm" pulse dot>
              {unreadCount > 99 ? '99+' : unreadCount}
            </Badge>
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-80 rounded-xl border-2 border-slate-200 bg-white shadow-overlay animate-scale-in">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <Typography variant="h5">{t('title')}</Typography>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-xs font-medium text-accent-600 hover:underline transition-colors"
              >
                {t('markAllRead')}
              </button>
            )}
          </header>

          <nav className="flex border-b border-slate-200 px-4" aria-label="Filter">
            {(['all', 'unread'] as const).map((key) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors duration-200 ${
                  tab === key
                    ? 'border-accent-500 text-accent-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {t(key === 'all' ? 'tabAll' : 'tabUnread')}
              </button>
            ))}
          </nav>

          <div className="max-h-72 overflow-y-auto custom-scrollbar">
            {loading && notifications.length === 0 && (
              <div className="space-y-3 p-4">
                <div className="h-4 w-48 animate-shimmer rounded" />
                <div className="h-4 w-36 animate-shimmer rounded" />
              </div>
            )}

            {!loading && displayed.length === 0 && (
              <div className="px-4 py-8 text-center">
                <Typography variant="bodySm" className="text-slate-500">
                  {t('empty')}
                </Typography>
                <Typography variant="bodyXs" className="mt-1 text-slate-500">
                  {t('emptyDescription')}
                </Typography>
              </div>
            )}

            {displayed.map((notif) => (
              <NotificationItem
                key={notif.notificationId}
                notification={notif}
                onRead={handleMarkRead}
                onClose={() => setOpen(false)}
                formatTime={formatTime}
              />
            ))}
          </div>

          <footer className="border-t border-slate-200 px-4 py-2 text-center">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="text-sm font-medium text-accent-600 hover:underline"
            >
              {t('viewAll')}
            </Link>
          </footer>
        </div>
      )}
    </div>
  );
}
