import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface GmailIntegration {
  email: string;
  status: 'active' | 'error' | 'disconnected';
  lastSuccessAt?: string;
  lastFailureAt?: string;
  lastError?: string;
  syncFrequencySeconds?: number;
  consecutiveFailures?: number;
  errorMessage?: string;
}

export interface SyncEvent {
  syncId: string;
  status: 'started' | 'completed' | 'failed';
  emailsFetched?: number;
  emailsIngested?: number;
  durationMs?: number;
  error?: string;
  startedAt: string;
  completedAt?: string;
}

export interface CalendarStatus {
  connected: boolean;
  email?: string;
  status?: string;
  lastSuccessAt?: string;
  lastError?: string;
}

// S17.07: Field names aligned with backend CalendarEventRecord (start/end not startAt/endAt)
export interface CalendarEvent {
  eventId: string;
  title: string;
  start: string;
  end: string;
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
        method: 'DELETE',
        params: { email },
      }),
      invalidatesTags: ['Gmail'],
    }),
    triggerGmailSync: builder.mutation<void, string>({
      query: (email) => ({
        url: '/integrations/gmail/sync-now',
        method: 'POST',
        params: { email },
        body: {},
      }),
      invalidatesTags: ['Gmail'],
    }),
    getGmailSyncLog: builder.query<{ events: SyncEvent[] }, { email: string; limit?: number }>({
      query: ({ email, limit = 20 }) => ({
        url: '/integrations/gmail/sync-log',
        params: { email, limit },
      }),
    }),
    updateGmailConfig: builder.mutation<void, { email: string; syncFrequencySeconds?: number }>({
      query: ({ email, ...body }) => ({
        url: '/integrations/gmail/config',
        method: 'PUT',
        params: { email },
        body,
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
    getCalendarEvents: builder.query<{ events: CalendarEvent[] }, { date: string }>({
      query: ({ date }) => ({
        url: '/calendar/events',
        params: { date },
      }),
      providesTags: ['CalendarEvents'],
    }),
    // S17.08: Link a calendar event to a deal
    linkCalendarEvent: builder.mutation<void, { eventId: string; dealId: string }>({
      query: ({ eventId, dealId }) => ({
        url: `/calendar/events/${eventId}/link-deal`,
        method: 'POST',
        body: { dealId },
      }),
      invalidatesTags: ['CalendarEvents'],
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
    // S17.05: List available Google Calendars and update sync config
    getCalendarList: builder.query<{ calendars: { calendarId: string; name: string; primary: boolean; selected: boolean }[] }, void>({
      query: () => ({ url: '/calendar/calendars' }),
      providesTags: ['Calendar'],
    }),
    updateCalendarConfig: builder.mutation<void, { selectedCalendarIds: string[] }>({
      query: (body) => ({ url: '/calendar/config', method: 'PATCH', body }),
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
  useTriggerGmailSyncMutation,
  useGetGmailSyncLogQuery,
  useUpdateGmailConfigMutation,
  useGetCalendarStatusQuery,
  useGetCalendarAuthUrlQuery,
  useGetCalendarEventsQuery,
  useLinkCalendarEventMutation,
  useUnlinkCalendarEventMutation,
  useDisconnectCalendarMutation,
  useGetCalendarListQuery,
  useUpdateCalendarConfigMutation,
  useGetSlackStatusQuery,
  useGetSlackChannelsQuery,
  useGetSlackAuthUrlQuery,
  useDisconnectSlackMutation,
  useUpdateSlackChannelMutation,
  useUpdateSlackNotificationConfigMutation,
} = integrationsApi;
