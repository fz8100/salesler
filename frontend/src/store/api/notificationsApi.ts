import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

// S19.09: Aligned with backend NotificationRecord fields
export interface NotificationItem {
  notificationId: string;
  type: string;
  title: string;
  body: string;
  read: boolean;
  linkUrl?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

// S19.10: Aligned with backend NotificationPreferencesRecord
export interface NotificationPreferences {
  preferences: Record<string, { inApp: boolean; email: 'realtime' | 'digest' | 'weekly' | 'off' }>;
  quietHours: { enabled: boolean; startHour: number; endHour: number; timezone: string };
  sound: boolean;
}

export const notificationsApi = createApi({
  reducerPath: 'notificationsApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Notifications', 'UnreadCount', 'NotificationPreferences'],
  endpoints: (builder) => ({
    listNotifications: builder.query<
      { notifications: NotificationItem[]; nextCursor: string | null; unreadCount?: number },
      { cursor?: string; limit?: number }
    >({
      query: ({ cursor, limit = 20 }) => ({
        url: '/notifications',
        params: { cursor, limit },
      }),
      providesTags: ['Notifications'],
    }),
    getUnreadCount: builder.query<{ count: number }, void>({
      query: () => ({ url: '/notifications/unread-count' }),
      providesTags: ['UnreadCount'],
    }),
    markRead: builder.mutation<void, string>({
      query: (id) => ({ url: `/notifications/${id}/read`, method: 'POST', body: {} }),
      invalidatesTags: ['Notifications', 'UnreadCount'],
    }),
    markAllRead: builder.mutation<void, void>({
      query: () => ({ url: '/notifications/read-all', method: 'POST', body: {} }),
      invalidatesTags: ['Notifications', 'UnreadCount'],
    }),
    getPreferences: builder.query<NotificationPreferences, void>({
      query: () => ({ url: '/notifications/preferences' }),
      providesTags: ['NotificationPreferences'],
    }),
    updatePreferences: builder.mutation<void, Partial<NotificationPreferences>>({
      query: (body) => ({ url: '/notifications/preferences', method: 'PATCH', body }),
      invalidatesTags: ['NotificationPreferences'],
    }),
    subscribePush: builder.mutation<void, { endpoint: string; keys: { p256dh: string; auth: string } }>({
      query: (body) => ({ url: '/notifications/push/subscribe', method: 'POST', body }),
    }),
  }),
});

export const {
  useListNotificationsQuery,
  useLazyListNotificationsQuery,
  useGetUnreadCountQuery,
  useMarkReadMutation,
  useMarkAllReadMutation,
  useGetPreferencesQuery,
  useUpdatePreferencesMutation,
  useSubscribePushMutation,
} = notificationsApi;
