import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface GmailIntegration {
  email: string;
  status: 'active' | 'error' | 'disconnected';
  lastSyncAt?: string;
  errorMessage?: string;
}

export interface CalendarStatus {
  connected: boolean;
  email?: string;
  status?: string;
  lastSuccessAt?: string;
  lastError?: string;
}

export interface CalendarEvent {
  eventId: string;
  title: string;
  startAt: string;
  endAt: string;
  attendees?: { email: string; name?: string }[];
  dealId?: string;
  dealName?: string;
  meetingUrl?: string;
}

export interface SlackStatus {
  connected: boolean;
  teamName?: string;
  status?: string;
  channelsMonitored?: number;
  notificationChannelId?: string;
  lastSuccessAt?: string;
  lastError?: string;
}

export interface SlackChannel {
  channelId: string;
  name: string;
  type?: 'im' | 'channel' | 'mpim' | 'group';
  isSlackConnect?: boolean;
  isMonitored: boolean;
}

export interface GmailTestResult {
  success: boolean;
  messagesFound?: number;
  errorMessage?: string;
}

export const integrationsApi = createApi({
  reducerPath: 'integrationsApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Gmail', 'Calendar', 'CalendarEvents', 'Slack', 'SlackChannels'],
  endpoints: (builder) => ({
    // Gmail
    getGmailStatus: builder.query<{ integrations: GmailIntegration[] }, void>({
      query: () => ({ url: '/integrations/gmail/status' }),
      providesTags: ['Gmail'],
    }),
    testGmailConnection: builder.mutation<GmailTestResult, { email: string; appPassword: string }>({
      query: (body) => ({ url: '/integrations/gmail/test', method: 'POST', body }),
    }),
    connectGmail: builder.mutation<void, { email: string; appPassword: string }>({
      query: (body) => ({ url: '/integrations/gmail/connect', method: 'POST', body }),
      invalidatesTags: ['Gmail'],
    }),
    disconnectGmail: builder.mutation<void, string>({
      query: (email) => ({
        url: `/integrations/gmail/disconnect`,
        method: 'POST',
        params: { email },
        body: {},
      }),
      invalidatesTags: ['Gmail'],
    }),
    // Calendar
    getCalendarStatus: builder.query<CalendarStatus, void>({
      query: () => ({ url: '/calendar/status' }),
      providesTags: ['Calendar'],
    }),
    getCalendarAuthUrl: builder.query<{ url: string }, { redirectTo?: string }>({
      query: ({ redirectTo }) => ({ url: '/calendar/auth-url', params: { redirectTo } }),
    }),
    getCalendarEvents: builder.query<{ events: CalendarEvent[] }, { from: string; to: string }>({
      query: ({ from, to }) => ({
        url: '/calendar/events',
        params: { from, to },
      }),
      providesTags: ['CalendarEvents'],
    }),
    unlinkCalendarEvent: builder.mutation<void, string>({
      query: (eventId) => ({
        url: `/calendar/events/${eventId}/unlink`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: ['CalendarEvents'],
    }),
    disconnectCalendar: builder.mutation<void, void>({
      query: () => ({ url: '/calendar/disconnect', method: 'DELETE' }),
      invalidatesTags: ['Calendar'],
    }),
    // Slack
    getSlackStatus: builder.query<SlackStatus, void>({
      query: () => ({ url: '/slack/status' }),
      providesTags: ['Slack'],
    }),
    getSlackChannels: builder.query<{ channels: SlackChannel[] }, void>({
      query: () => ({ url: '/slack/channels' }),
      providesTags: ['SlackChannels'],
    }),
    getSlackAuthUrl: builder.query<{ url: string }, void>({
      query: () => ({ url: '/slack/auth-url' }),
    }),
    disconnectSlack: builder.mutation<void, void>({
      query: () => ({ url: '/slack/disconnect', method: 'DELETE' }),
      invalidatesTags: ['Slack', 'SlackChannels'],
    }),
    updateSlackChannel: builder.mutation<void, { channelId: string; isMonitored: boolean }>({
      query: ({ channelId, isMonitored }) => ({
        url: `/slack/channels/${channelId}`,
        method: 'PATCH',
        body: { isMonitored },
      }),
      invalidatesTags: ['SlackChannels'],
    }),
    updateSlackNotificationConfig: builder.mutation<void, { notificationChannelId: string }>({
      query: (body) => ({ url: '/slack/notification-config', method: 'PATCH', body }),
      invalidatesTags: ['Slack'],
    }),
  }),
});

export const {
  useGetGmailStatusQuery,
  useLazyGetCalendarAuthUrlQuery,
  useLazyGetSlackAuthUrlQuery,
  useTestGmailConnectionMutation,
  useConnectGmailMutation,
  useDisconnectGmailMutation,
  useGetCalendarStatusQuery,
  useGetCalendarAuthUrlQuery,
  useGetCalendarEventsQuery,
  useUnlinkCalendarEventMutation,
  useDisconnectCalendarMutation,
  useGetSlackStatusQuery,
  useGetSlackChannelsQuery,
  useGetSlackAuthUrlQuery,
  useDisconnectSlackMutation,
  useUpdateSlackChannelMutation,
  useUpdateSlackNotificationConfigMutation,
} = integrationsApi;
