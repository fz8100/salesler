'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { apiClient } from '@/lib/apiClient';
import { getUser } from '@/lib/authClient';
import { useRealtime } from '@/hooks/useRealtime';
import Typography from './Typography';
import NotificationItem from './NotificationItem';
import type { NotificationData } from './NotificationItem';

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

// Lazy-loaded audio for notification sound
let notifAudio: HTMLAudioElement | null = null;
function playNotificationSound(): void {
  if (typeof window === 'undefined') return;
  if (!notifAudio) notifAudio = new Audio('/sounds/notification.mp3');
  notifAudio.currentTime = 0;
  notifAudio.play().catch(() => { /* autoplay policy — ignore */ });
}

export default function NotificationBell() {
  const t = useTranslations('settings.notifications.bell');
  const formatTime = useTimeFormatter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'all' | 'unread'>('unread');
  const [notifications, setNotifications] = useState<NotificationData[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const soundEnabledRef = useRef(false);
  const user = getUser();

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get<{
        notifications: NotificationData[];
        unreadCount: number;
      }>('/notifications?limit=10');
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // Silently fail
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await apiClient.get<{ count: number }>('/notifications/unread-count');
      setUnreadCount(res.count);
    } catch {
      // Silently fail
    }
  }, []);

  // Fetch sound preference on mount
  useEffect(() => {
    fetchUnreadCount();
    apiClient
      .get<{ sound: boolean }>('/notifications/preferences')
      .then((res) => { soundEnabledRef.current = res.sound; })
      .catch(() => { /* Silently fail */ });
  }, [fetchUnreadCount]);

  // Listen for new notifications via WebSocket
  useRealtime(
    user?.workspaceId ? `user:${user.id}` : [],
    useCallback(
      (msg) => {
        if (msg.type === 'notification.created') {
          const notif = msg.notification as NotificationData;
          setNotifications((prev) => [{ ...notif, read: false }, ...prev].slice(0, 10));
          setUnreadCount((prev) => prev + 1);

          // Toast notification
          toast(notif.title, { description: notif.body });

          // Sound (if enabled)
          if (soundEnabledRef.current) playNotificationSound();
        }
      },
      [],
    ),
  );

  // Close on outside click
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
    if (!open) fetchNotifications();
  };

  const handleMarkAllRead = async () => {
    try {
      await apiClient.post('/notifications/read-all');
      setUnreadCount(0);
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
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      // Silently fail
    }
  };

  const displayed = tab === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={handleOpen}
        className="relative min-h-11 min-w-11 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-700"
        aria-label={t('title')}
      >
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0" />
        </svg>
        {unreadCount > 0 && (
          <Typography
            variant="bodyXs"
            as="span"
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 !text-[10px] font-bold !leading-none text-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </Typography>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1 w-80 rounded-xl border border-slate-200 bg-white shadow-lg">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <Typography variant="h5">{t('title')}</Typography>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-xs font-medium text-accent-600 hover:underline"
              >
                {t('markAllRead')}
              </button>
            )}
          </header>

          {/* All / Unread tabs */}
          <nav className="flex border-b border-slate-200 px-4" aria-label="Filter">
            {(['all', 'unread'] as const).map((key) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                  tab === key
                    ? 'border-accent-500 text-accent-600'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {t(key === 'all' ? 'tabAll' : 'tabUnread')}
              </button>
            ))}
          </nav>

          <div className="max-h-72 overflow-y-auto">
            {loading && notifications.length === 0 && (
              <div className="space-y-3 p-4">
                <div className="h-4 w-48 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-36 animate-pulse rounded bg-slate-100" />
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
