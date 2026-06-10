import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';
import { dashboardApi } from './dashboardApi';

export interface Deal {
  dealId: string;
  name: string;
  value: number;
  stage: string;
  stageName: string;
  contactId?: string;
  contactName?: string;
  companyId?: string;
  companyName?: string;
  closeDate?: string;
  notes?: string;
  notesEditedBy?: string;
  snoozedUntil?: string;
  tags: string[];
  source: 'auto_email' | 'manual' | 'imported';
  sourceEmailId?: string;
  sourceClassifierConfidence?: number;
  userArchived?: boolean;
  ownerId?: string;
  ownerName?: string;
  status: 'open' | 'won' | 'lost';
  daysInStage: number;
  lastActivityAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PipelineStage {
  id: string;
  name: string;
  color: string;
  order: number;
  isTerminal: boolean;
  terminalType: 'won' | 'lost' | null;
}

export interface Activity {
  activityId: string;
  type: string;
  title: string;
  description?: string;
  userName?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface VoiceMemo {
  memoId: string;
  dealId: string;
  status: 'processing' | 'complete' | 'failed';
  transcript?: string;
  summary?: string;
  durationSeconds?: number;
  createdAt: string;
}

export interface CreateDealBody {
  name: string;
  value?: number;
  stage?: string;
  contactName?: string;
  companyName?: string;
  closeDate?: string;
  notes?: string;
}

export interface UpdateDealBody {
  name?: string;
  value?: number;
  stage?: string;
  contactName?: string;
  companyName?: string;
  closeDate?: string;
  notes?: string;
}

export const dealsApi = createApi({
  reducerPath: 'dealsApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Deals', 'DealDetail', 'Stages', 'DealActivities', 'VoiceMemos'],
  endpoints: (builder) => ({
    listDeals: builder.query<{ deals: Deal[]; cursor?: string }, { q?: string; limit?: number; cursor?: string }>({
      query: ({ q, limit = 200, cursor }) => ({
        url: '/deals',
        params: { q, limit, cursor },
      }),
      providesTags: ['Deals'],
    }),
    getDeal: builder.query<Deal, string>({
      query: (id) => ({ url: `/deals/${id}` }),
      providesTags: (_result, _error, id) => [{ type: 'DealDetail', id }],
    }),
    listStages: builder.query<{ stages: PipelineStage[] }, void>({
      query: () => ({ url: '/deals/stages/list' }),
      providesTags: ['Stages'],
    }),
    createDeal: builder.mutation<{ dealId: string }, CreateDealBody>({
      query: (body) => ({ url: '/deals', method: 'POST', body }),
      invalidatesTags: ['Deals'],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        await queryFulfilled;
        dispatch(dashboardApi.util.invalidateTags(['Stats', 'Activity', 'Attention']));
      },
    }),
    updateDeal: builder.mutation<Deal, { id: string; body: UpdateDealBody }>({
      query: ({ id, body }) => ({ url: `/deals/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_result, _error, { id }) => ['Deals', { type: 'DealDetail', id }],
    }),
    closeDeal: builder.mutation<void, { id: string; result: 'won' | 'lost'; reason?: string }>({
      query: ({ id, result, reason }) => ({
        url: `/deals/${id}/close`,
        method: 'POST',
        body: { result, reason },
      }),
      invalidatesTags: (_result, _error, { id }) => ['Deals', { type: 'DealDetail', id }],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        await queryFulfilled;
        dispatch(dashboardApi.util.invalidateTags(['Stats', 'Activity', 'Attention']));
      },
    }),
    markNotDeal: builder.mutation<void, { id: string; reason?: string }>({
      query: ({ id, reason }) => ({
        url: `/deals/${id}/mark-not-deal`,
        method: 'POST',
        body: { reason },
      }),
      invalidatesTags: (_result, _error, { id }) => ['Deals', { type: 'DealDetail', id }],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        await queryFulfilled;
        dispatch(dashboardApi.util.invalidateTags(['Stats', 'Activity', 'Attention']));
      },
    }),
    deleteDeal: builder.mutation<void, string>({
      query: (id) => ({ url: `/deals/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Deals'],
      async onQueryStarted(_, { dispatch, queryFulfilled }) {
        await queryFulfilled;
        dispatch(dashboardApi.util.invalidateTags(['Stats', 'Activity', 'Attention']));
      },
    }),
    // Snooze
    snoozeDeal: builder.mutation<void, { id: string; until: string }>({
      query: ({ id, until }) => ({ url: `/deals/${id}/snooze`, method: 'POST', body: { until } }),
      invalidatesTags: (_result, _error, { id }) => ['Deals', { type: 'DealDetail', id }],
    }),
    unsnoozeDeal: builder.mutation<void, string>({
      query: (id) => ({ url: `/deals/${id}/unsnooze`, method: 'POST', body: {} }),
      invalidatesTags: (_result, _error, id) => ['Deals', { type: 'DealDetail', id }],
    }),
    // Duplicate
    duplicateDeal: builder.mutation<Deal, string>({
      query: (id) => ({ url: `/deals/${id}/duplicate`, method: 'POST', body: {} }),
      invalidatesTags: ['Deals'],
    }),
    // Bulk operations
    bulkUpdateDeals: builder.mutation<{ updated: number }, { dealIds: string[]; updates: { stage?: string; ownerId?: string; ownerName?: string; tags?: string[] } }>({
      query: (body) => ({ url: '/deals/bulk-update', method: 'POST', body }),
      invalidatesTags: ['Deals'],
    }),
    bulkDeleteDeals: builder.mutation<{ deleted: number }, { dealIds: string[] }>({
      query: (body) => ({ url: '/deals/bulk-delete', method: 'POST', body }),
      invalidatesTags: ['Deals'],
    }),
    // Export
    exportDealsCSV: builder.query<string, { stage?: string; q?: string }>({
      query: ({ stage, q }) => ({
        url: '/deals/export',
        params: { stage, q },
        responseHandler: (response: Response) => response.text(),
      }),
    }),
    // Stage management
    createStage: builder.mutation<{ stage: PipelineStage }, { name: string; color: string }>({
      query: (body) => ({ url: '/deals/stages', method: 'POST', body }),
      invalidatesTags: ['Stages'],
    }),
    updateStage: builder.mutation<void, { stageId: string; name?: string; color?: string }>({
      query: ({ stageId, ...body }) => ({ url: `/deals/stages/${stageId}`, method: 'PATCH', body }),
      invalidatesTags: ['Stages'],
    }),
    deleteStage: builder.mutation<void, string>({
      query: (stageId) => ({ url: `/deals/stages/${stageId}`, method: 'DELETE' }),
      invalidatesTags: ['Stages'],
    }),
    reorderStages: builder.mutation<{ stages: PipelineStage[] }, { stageIds: string[] }>({
      query: (body) => ({ url: '/deals/stages/reorder', method: 'POST', body }),
      invalidatesTags: ['Stages'],
    }),
    resetStages: builder.mutation<{ stages: PipelineStage[] }, void>({
      query: () => ({ url: '/deals/stages/reset', method: 'POST', body: {} }),
      invalidatesTags: ['Stages'],
    }),
    // Timeline / Activities
    getDealActivities: builder.query<
      { activities: Activity[]; cursor?: string },
      { dealId: string; cursor?: string; limit?: number }
    >({
      query: ({ dealId, cursor, limit = 50 }) => ({
        url: `/deals/${dealId}/activities`,
        params: { cursor, limit },
      }),
      providesTags: (_result, _error, { dealId }) => [{ type: 'DealActivities', id: dealId }],
    }),
    addActivityNote: builder.mutation<Activity, { dealId: string; body: string }>({
      query: ({ dealId, body }) => ({
        url: `/deals/${dealId}/activities/note`,
        method: 'POST',
        body: { body },
      }),
      invalidatesTags: (_result, _error, { dealId }) => [{ type: 'DealActivities', id: dealId }],
    }),
    // Voice memos
    listVoiceMemos: builder.query<{ memos: VoiceMemo[] }, { dealId: string; limit?: number }>({
      query: ({ dealId, limit = 20 }) => ({
        url: '/voice',
        params: { dealId, limit },
      }),
      providesTags: (_result, _error, { dealId }) => [{ type: 'VoiceMemos', id: dealId }],
    }),
    deleteVoiceMemo: builder.mutation<void, { memoId: string; dealId: string }>({
      query: ({ memoId }) => ({ url: `/voice/${memoId}`, method: 'DELETE' }),
      invalidatesTags: (_result, _error, { dealId }) => [{ type: 'VoiceMemos', id: dealId }],
    }),
    getVoiceUsage: builder.query<{ minutesUsed: number; monthlyLimit: number }, void>({
      query: () => ({ url: '/voice/usage' }),
    }),
    startVoiceUpload: builder.mutation<{ memoId: string; uploadUrl: string; audioS3Key: string }, { dealId: string }>({
      query: (body) => ({ url: '/voice/start', method: 'POST', body }),
    }),
    finalizeVoiceUpload: builder.mutation<
      void,
      { memoId: string; audioS3Key: string; durationSeconds: number; dealId: string }
    >({
      query: ({ memoId, ...body }) => ({ url: `/voice/${memoId}/finalize`, method: 'POST', body }),
      invalidatesTags: (_result, _error, { dealId }) => [{ type: 'VoiceMemos', id: dealId }],
    }),
    // Email context for deal (used by followup modal)
    getDealEmailContext: builder.query<
      {
        hasEmailContext: boolean;
        threadId?: string;
        replyToEmail?: string;
        replySubject?: string;
        fromEmail?: string;
        inReplyTo?: string;
      },
      string
    >({
      query: (dealId) => ({ url: `/deals/${dealId}/email-context` }),
    }),
    // AI followup usage (pre-emptive quota check)
    getFollowupUsage: builder.query<
      { used: number; limit: number | null; remaining: number | null; tier: string },
      void
    >({
      query: () => ({ url: '/followup/usage' }),
    }),
    // AI draft followup
    draftFollowup: builder.mutation<
      { draftId: string; status: string },
      { dealId?: string; threadId?: string; tone: string; length: string }
    >({
      query: (body) => ({ url: '/followup/draft', method: 'POST', body }),
    }),
    getFollowupDraft: builder.query<
      { draftId: string; status: 'generating' | 'complete' | 'failed'; draftText?: string; error?: string },
      string
    >({
      query: (draftId) => ({ url: `/followup/draft/${draftId}` }),
    }),
    refineFollowup: builder.mutation<
      { refinedText: string },
      {
        currentDraft: string;
        action: string;
        objectionText?: string;
        dealId?: string;
        threadId?: string;
        tone: string;
        length: string;
      }
    >({
      query: (body) => ({ url: '/followup/refine', method: 'POST', body }),
    }),
  }),
});

export const {
  useListDealsQuery,
  useLazyListDealsQuery,
  useGetDealQuery,
  useListStagesQuery,
  useCreateDealMutation,
  useUpdateDealMutation,
  useCloseDealMutation,
  useMarkNotDealMutation,
  useDeleteDealMutation,
  useSnoozeDealMutation,
  useUnsnoozeDealMutation,
  useDuplicateDealMutation,
  useBulkUpdateDealsMutation,
  useBulkDeleteDealsMutation,
  useLazyExportDealsCSVQuery,
  useCreateStageMutation,
  useUpdateStageMutation,
  useDeleteStageMutation,
  useReorderStagesMutation,
  useResetStagesMutation,
  useGetDealActivitiesQuery,
  useAddActivityNoteMutation,
  useListVoiceMemosQuery,
  useDeleteVoiceMemoMutation,
  useGetVoiceUsageQuery,
  useStartVoiceUploadMutation,
  useFinalizeVoiceUploadMutation,
  useGetFollowupUsageQuery,
  useDraftFollowupMutation,
  useLazyGetFollowupDraftQuery,
  useRefineFollowupMutation,
  useLazyGetDealEmailContextQuery,
} = dealsApi;
