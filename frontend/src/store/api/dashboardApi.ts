import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface BriefData {
  narrative: string;
  priorityDeals: { dealId: string; name: string; reason: string }[];
  wins: { dealId: string; name: string; value: number }[];
  totalOpenDeals: number;
  totalOpenValue: number;
  regenerateCount: number;
  generatedAt: string;
}

export interface AttentionCard {
  dealId: string;
  dealName: string;
  value: number;
  stage: string;
  stageName: string;
  score: number;
  factors: string[];
  aiReason?: string;
}

export interface Reminder {
  reminderId: string;
  dealId: string;
  dealName: string;
  dealValue: number;
  type: 'stale_deal' | 'proposal_no_reply' | 'high_value_stalled' | 'meeting_followup' | 're_engagement';
  title: string;
  description: string;
  status: string;
  createdAt: string;
}

export interface RevenueTrendPoint {
  date: string;
  won: number;
  pipeline: number;
  proposals: number;
}

export interface WinRateTrendPoint {
  week: string;
  rate: number;
}

export interface PipelineFunnelStage {
  stage: string;
  count: number;
  value: number;
}

export interface ProposalBreakdown {
  draft: number;
  sent: number;
  viewed: number;
  accepted: number;
  rejected: number;
}

export interface DashboardStats {
  totalPipelineValue: number;
  totalPipelineChange: number;
  dealsThisWeek: number;
  proposalsSent7d: number;
  winRate30d: number;
  winRateSampleSize: number;
  openDealsCount: number;
  wonCount30d: number;
  lostCount30d: number;
  forecastedRevenue: number;
  avgDealSize: number;
  avgCloseDays: number;
  stageConversion: Array<{ from: string; to: string; rate: number; fromCount: number; toCount: number }>;
  dealVelocity: Array<{ stage: string; avgDays: number; dealCount: number }>;
  revenueTrend: RevenueTrendPoint[];
  winRateTrend: WinRateTrendPoint[];
  pipelineFunnel: PipelineFunnelStage[];
  proposalBreakdown: ProposalBreakdown;
  /** 12-week sparkline arrays for metric cards */
  dealsSparkline: number[];
  revenueSparkline: number[];
  proposalsSparkline: number[];
  recentWins: { dealId: string; name: string; value: number; wonLostAt: string }[];
  activityHeatmap: { hour: number; day: number; count: number }[];
}

export interface ActivityItem {
  id: string;
  eventType: string;
  description: string;
  entityType?: string;
  entityId?: string;
  userName?: string;
  timestamp: string;
}

export interface DashboardPreferences {
  timezone: string;
  briefEnabled: boolean;
  briefHour: number;
}

export const dashboardApi = createApi({
  reducerPath: 'dashboardApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Brief', 'Attention', 'Reminders', 'Stats', 'Activity', 'DashboardPreferences'],
  endpoints: (builder) => ({
    getBrief: builder.query<BriefData, void>({
      query: () => ({ url: '/dashboard/brief' }),
      providesTags: ['Brief'],
    }),
    getAttention: builder.query<AttentionCard[], { limit?: number }>({
      query: ({ limit = 5 }) => ({ url: '/dashboard/attention', params: { limit } }),
      providesTags: ['Attention'],
    }),
    getReminders: builder.query<Reminder[], void>({
      query: () => ({ url: '/dashboard/reminders' }),
      providesTags: ['Reminders'],
    }),
    getStats: builder.query<DashboardStats, void>({
      query: () => ({ url: '/dashboard/stats' }),
      providesTags: ['Stats'],
    }),
    getActivity: builder.query<ActivityItem[], { limit?: number }>({
      query: ({ limit = 15 }) => ({ url: '/dashboard/activity', params: { limit } }),
      providesTags: ['Activity'],
    }),
    getPreferences: builder.query<DashboardPreferences, void>({
      query: () => ({ url: '/dashboard/preferences' }),
      providesTags: ['DashboardPreferences'],
    }),
    updatePreferences: builder.mutation<DashboardPreferences, Partial<DashboardPreferences>>({
      query: (body) => ({ url: '/dashboard/preferences', method: 'PATCH', body }),
      invalidatesTags: ['DashboardPreferences'],
    }),
    regenerateBrief: builder.mutation<void, void>({
      query: () => ({ url: '/dashboard/brief/regenerate', method: 'POST', body: {} }),
      invalidatesTags: ['Brief', 'Reminders', 'Attention'],
    }),
    snoozeReminder: builder.mutation<void, { reminderId: string; duration: number }>({
      query: ({ reminderId, duration }) => ({
        url: `/dashboard/reminders/${reminderId}/snooze`,
        method: 'POST',
        body: { duration },
      }),
      invalidatesTags: ['Reminders'],
    }),
    dismissReminder: builder.mutation<void, { reminderId: string }>({
      query: ({ reminderId }) => ({
        url: `/dashboard/reminders/${reminderId}/dismiss`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: ['Reminders'],
    }),
    snoozeAttention: builder.mutation<void, { dealId: string }>({
      query: ({ dealId }) => ({
        url: `/dashboard/attention/${dealId}/snooze`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: ['Attention'],
    }),
    dismissAttention: builder.mutation<void, { dealId: string }>({
      query: ({ dealId }) => ({
        url: `/dashboard/attention/${dealId}/dismiss`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: ['Attention'],
    }),
  }),
});

export const {
  useGetBriefQuery,
  useGetAttentionQuery,
  useGetRemindersQuery,
  useGetStatsQuery,
  useGetActivityQuery,
  useGetPreferencesQuery,
  useUpdatePreferencesMutation,
  useRegenerateBriefMutation,
  useSnoozeReminderMutation,
  useDismissReminderMutation,
  useSnoozeAttentionMutation,
  useDismissAttentionMutation,
} = dashboardApi;
