import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery, type ApiError } from '../baseQuery';

export interface WorkspaceData {
  workspaceId: string;
  name: string;
  ownerId: string;
  tier: string;
  emailSignature?: string;
  followupDefaultTone?: 'formal' | 'friendly' | 'casual';
  followupDefaultLength?: 'short' | 'medium' | 'long';
}

export interface Member {
  userId: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'member';
  joinedAt: string;
}

export interface Invite {
  inviteId: string;
  email: string;
  role: string;
  status: 'pending' | 'expired';
  createdAt: string;
}

// S16.07: description is optional to match backend BrandVoice type
export interface BrandVoiceData {
  tone: string;
  description?: string;
  samples: [string, string, string];
  industry?: string;
  customerType?: string;
  lastUpdatedAt?: string;
}

export interface ApiKey {
  keyId: string;
  name: string;
  prefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface AuditLogEntry {
  logId: string;
  userId?: string;
  userName?: string;
  eventType: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}

export interface Subscription {
  tier: string;
  status: string;
  billingCycle?: string | null;
  currentPeriodStart?: string | null;
  currentPeriodEnd?: string | null;
  cancelAtPeriodEnd?: boolean;
  seats?: {
    included: number;
    used: number;
    addOns: number;
    addOnPricePerSeat: number;
  };
  amount?: number;
  currency?: string;
  nextChargeAt?: string | null;
  nextChargeAmount?: number;
  trial?: {
    expiresAt: string;
    daysRemaining: number;
    extendedOnce: boolean;
  } | null;
}

// S20.13: Aligned with backend InvoiceRecord fields
export interface Invoice {
  invoiceId: string;
  amount: number;
  currency: string;
  status: 'paid' | 'pending' | 'failed';
  pdfUrl?: string;
  date: string;
  periodStart: string;
  periodEnd: string;
}

export const settingsApi = createApi({
  reducerPath: 'settingsApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: [
    'Workspace',
    'Members',
    'Invites',
    'BrandVoice',
    'ApiKeys',
    'AuditLog',
    'Subscription',
    'Invoices',
  ],
  endpoints: (builder) => ({
    // Workspace
    getWorkspace: builder.query<WorkspaceData, string>({
      query: (workspaceId) => ({ url: `/workspaces/${workspaceId}` }),
      providesTags: ['Workspace'],
    }),
    updateWorkspace: builder.mutation<WorkspaceData, { workspaceId: string; name: string }>({
      query: ({ workspaceId, name }) => ({
        url: `/workspaces/${workspaceId}`,
        method: 'PATCH',
        body: { name },
      }),
      invalidatesTags: ['Workspace'],
    }),
    deleteWorkspace: builder.mutation<void, { workspaceId: string; password: string }>({
      query: ({ workspaceId, password }) => ({
        url: `/workspaces/${workspaceId}`,
        method: 'DELETE',
        body: { password },
      }),
    }),
    // Team
    listMembers: builder.query<{ members: Member[]; totalSeats: number; usedSeats: number; tier: string }, string>({
      query: (workspaceId) => ({ url: `/workspaces/${workspaceId}/members` }),
      providesTags: ['Members'],
    }),
    updateMemberRole: builder.mutation<void, { workspaceId: string; memberId: string; role: string }>({
      query: ({ workspaceId, memberId, role }) => ({
        url: `/workspaces/${workspaceId}/members/${memberId}`,
        method: 'PATCH',
        body: { role },
      }),
      invalidatesTags: ['Members'],
    }),
    removeMember: builder.mutation<void, { workspaceId: string; memberId: string }>({
      query: ({ workspaceId, memberId }) => ({
        url: `/workspaces/${workspaceId}/members/${memberId}/remove`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: ['Members'],
    }),
    // G5: Leave workspace (self-service member leave)
    leaveWorkspace: builder.mutation<void, { workspaceId: string }>({
      query: ({ workspaceId }) => ({
        url: `/workspaces/${workspaceId}/leave`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: ['Members'],
    }),
    listInvites: builder.query<{ invites: Invite[] }, string>({
      query: (workspaceId) => ({ url: `/workspaces/${workspaceId}/invites` }),
      providesTags: ['Invites'],
    }),
    sendInvite: builder.mutation<void, { workspaceId: string; email: string; role: string; personalMessage?: string }>({
      query: ({ workspaceId, email, role, personalMessage }) => ({
        url: `/workspaces/${workspaceId}/invites`,
        method: 'POST',
        body: { email, role, personalMessage },
      }),
      invalidatesTags: ['Invites'],
    }),
    cancelInvite: builder.mutation<void, { workspaceId: string; inviteId: string }>({
      query: ({ workspaceId, inviteId }) => ({
        url: `/workspaces/${workspaceId}/invites/${inviteId}`,
        method: 'DELETE',
      }),
      invalidatesTags: ['Invites'],
    }),
    // Brand Voice
    getBrandVoice: builder.query<BrandVoiceData, void>({
      query: () => ({ url: '/workspaces/brand-voice' }),
      providesTags: ['BrandVoice'],
    }),
    updateBrandVoice: builder.mutation<{ brandVoice: BrandVoiceData }, Partial<BrandVoiceData>>({
      query: (body) => ({ url: '/workspaces/brand-voice', method: 'PATCH', body }),
      invalidatesTags: ['BrandVoice'],
    }),
    previewBrandVoice: builder.mutation<{ preview: string }, { context: string }>({
      query: (body) => ({ url: '/workspaces/brand-voice/preview', method: 'POST', body }),
    }),
    resetBrandVoice: builder.mutation<{ brandVoice: BrandVoiceData }, void>({
      query: () => ({ url: '/workspaces/brand-voice/reset', method: 'POST', body: {} }),
      invalidatesTags: ['BrandVoice'],
    }),
    // API Keys
    listApiKeys: builder.query<{ keys: ApiKey[] }, void>({
      query: () => ({ url: '/api-keys' }),
      providesTags: ['ApiKeys'],
    }),
    createApiKey: builder.mutation<{ key: ApiKey; rawToken: string }, { name: string }>({
      query: (body) => ({ url: '/api-keys', method: 'POST', body }),
      invalidatesTags: ['ApiKeys'],
    }),
    deleteApiKey: builder.mutation<void, string>({
      query: (keyId) => ({ url: `/api-keys/${keyId}`, method: 'DELETE' }),
      invalidatesTags: ['ApiKeys'],
    }),
    // Audit Log
    listAuditLog: builder.query<
      { items: AuditLogEntry[]; cursor?: string },
      { userId?: string; eventType?: string; entityType?: string; cursor?: string; limit?: number }
    >({
      query: ({ userId, eventType, entityType, cursor, limit = 50 }) => ({
        url: '/audit-logs',
        params: { userId, eventType, entityType, cursor, limit },
      }),
      providesTags: ['AuditLog'],
    }),
    // Billing
    getSubscription: builder.query<Subscription, void>({
      query: () => ({ url: '/billing/subscription' }),
      providesTags: ['Subscription'],
    }),
    listInvoices: builder.query<{ invoices: Invoice[]; cursor?: string }, { cursor?: string; limit?: number }>({
      query: ({ cursor, limit = 10 }) => ({
        url: '/billing/invoices',
        params: { cursor, limit },
      }),
      providesTags: ['Invoices'],
    }),
    createCheckout: builder.mutation<{ checkoutUrl: string }, { tier: string; billingCycle: string; seatCount?: number }>({
      query: (body) => ({ url: '/billing/checkout', method: 'POST', body }),
    }),
    getBillingPortal: builder.mutation<{ portalUrl: string }, void>({
      query: () => ({ url: '/billing/portal', method: 'POST', body: {} }),
    }),
    reactivateSubscription: builder.mutation<void, void>({
      query: () => ({ url: '/billing/reactivate', method: 'POST', body: {} }),
      invalidatesTags: ['Subscription'],
    }),
    cancelSubscription: builder.mutation<void, { reason?: string; feedback?: string }>({
      query: (body) => ({ url: '/billing/cancel', method: 'POST', body }),
      invalidatesTags: ['Subscription'],
    }),
    // S20.10: Switch billing cycle (monthly <-> annual)
    changeBillingCycle: builder.mutation<{ prorationAmount?: number }, { billingCycle: 'monthly' | 'annual' }>({
      query: (body) => ({ url: '/billing/change-cycle', method: 'POST', body }),
      invalidatesTags: ['Subscription'],
    }),
    // G9: Downgrade subscription to a lower tier
    downgradeSubscription: builder.mutation<{ previousTier: string; tier: string }, { tier: string }>({
      query: (body) => ({ url: '/billing/downgrade', method: 'POST', body }),
      invalidatesTags: ['Subscription', 'Members'],
    }),
    // GAP-53: Seat management
    addSeat: builder.mutation<{ totalSeats: number; addOnSeats: number }, void>({
      query: () => ({ url: '/billing/seats/add', method: 'POST', body: {} }),
      invalidatesTags: ['Subscription'],
    }),
    removeSeat: builder.mutation<{ totalSeats: number; addOnSeats: number }, void>({
      query: () => ({ url: '/billing/seats/remove', method: 'POST', body: {} }),
      invalidatesTags: ['Subscription'],
    }),
    // GAP-46: Start 14-day Solo trial
    startTrial: builder.mutation<{ tier: string; status: string; trialExpiresAt: string; daysRemaining: number }, void>({
      query: () => ({ url: '/billing/trial', method: 'POST', body: {} }),
      invalidatesTags: ['Subscription'],
    }),
    // GAP-48: Extend trial
    extendTrial: builder.mutation<{ trialExpiresAt: string; daysRemaining: number }, void>({
      query: () => ({ url: '/billing/trial/extend', method: 'POST', body: {} }),
      invalidatesTags: ['Subscription'],
    }),
    // Audit Log Export (blob download — uses custom queryFn)
    exportAuditLog: builder.mutation<
      string,
      { userId?: string; eventType?: string; entityType?: string }
    >({
      queryFn: async (args, api) => {
        const state = api.getState() as { auth: { accessToken: string | null } };
        const token = state.auth.accessToken;
        const apiUrl = process.env.NEXT_PUBLIC_API_URL;
        const params = new URLSearchParams();
        if (args.userId) params.set('userId', args.userId);
        if (args.eventType) params.set('eventType', args.eventType);
        if (args.entityType) params.set('entityType', args.entityType);
        try {
          const res = await fetch(`${apiUrl}/audit-logs/export?${params.toString()}`, {
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            credentials: 'include',
          });
          if (!res.ok) {
            return { error: { status: res.status, code: 'EXPORT_FAILED', message: 'Export failed' } as ApiError };
          }
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          return { data: url };
        } catch {
          return { error: { status: 0, code: 'NETWORK_ERROR', message: 'Export request failed' } as ApiError };
        }
      },
    }),
  }),
});

export const {
  useGetWorkspaceQuery,
  useLazyListAuditLogQuery,
  useLazyListInvoicesQuery,
  useUpdateWorkspaceMutation,
  useDeleteWorkspaceMutation,
  useListMembersQuery,
  useUpdateMemberRoleMutation,
  useRemoveMemberMutation,
  useLeaveWorkspaceMutation,
  useListInvitesQuery,
  useSendInviteMutation,
  useCancelInviteMutation,
  useGetBrandVoiceQuery,
  useUpdateBrandVoiceMutation,
  usePreviewBrandVoiceMutation,
  useResetBrandVoiceMutation,
  useListApiKeysQuery,
  useCreateApiKeyMutation,
  useDeleteApiKeyMutation,
  useListAuditLogQuery,
  useGetSubscriptionQuery,
  useListInvoicesQuery,
  useCreateCheckoutMutation,
  useGetBillingPortalMutation,
  useReactivateSubscriptionMutation,
  useCancelSubscriptionMutation,
  useChangeBillingCycleMutation,
  useDowngradeSubscriptionMutation,
  useAddSeatMutation,
  useRemoveSeatMutation,
  useStartTrialMutation,
  useExtendTrialMutation,
  useExportAuditLogMutation,
} = settingsApi;
