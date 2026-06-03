import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface AdminOverview {
  workspaces: number;
  users: number;
  mrrEstimate: number;
  pendingIssues: number;
  recentSignups: unknown[];
  recentActivity: unknown[];
}

export interface AdminUser {
  userId: string;
  name: string;
  email: string;
  isVerified: boolean;
  isLocked: boolean;
  isSuperAdmin: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface AdminUserDetail {
  user: AdminUser;
  workspaces: unknown[];
  loginHistory: unknown[];
  recentAudit: unknown[];
}

export interface AdminWorkspace {
  workspaceId: string;
  name: string;
  tier: string;
  memberCount: number;
  isSuspended: boolean;
  createdAt: string;
}

export interface AdminWorkspaceDetail {
  workspace: AdminWorkspace;
  owner: AdminUser;
  members: unknown[];
  recentAudit: unknown[];
}

export interface AdminAuditEntry {
  logId: string;
  workspaceId?: string;
  workspaceName?: string;
  userId?: string;
  userName?: string;
  eventType: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface SystemInfo {
  superadmins: { userId: string; email: string }[];
  stage: string;
  gitSha: string;
}

export interface HealthCheck {
  ddb: 'ok' | 'error';
  eventbridge: 'ok' | 'error';
  ses: 'ok' | 'error';
  anthropic: 'ok' | 'error';
}

export const adminApi = createApi({
  reducerPath: 'adminApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['AdminOverview', 'AdminUsers', 'AdminUserDetail', 'AdminWorkspaces', 'AdminWorkspaceDetail', 'AdminAudit', 'SystemInfo', 'SystemHealth'],
  endpoints: (builder) => ({
    getOverview: builder.query<AdminOverview, void>({
      query: () => ({ url: '/admin/overview' }),
      providesTags: ['AdminOverview'],
    }),
    listUsers: builder.query<
      { items: AdminUser[]; cursor?: string },
      { q?: string; verified?: string; locked?: string; cursor?: string; limit?: number }
    >({
      query: ({ q, verified, locked, cursor, limit = 50 }) => ({
        url: '/admin/users',
        params: { q, verified, locked, cursor, limit },
      }),
      providesTags: ['AdminUsers'],
    }),
    getUser: builder.query<AdminUserDetail, string>({
      query: (id) => ({ url: `/admin/users/${id}` }),
      providesTags: (_result, _error, id) => [{ type: 'AdminUserDetail', id }],
    }),
    lockUser: builder.mutation<void, { id: string; password: string; reason?: string }>({
      query: ({ id, ...body }) => ({
        url: `/admin/users/${id}/lock`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'AdminUserDetail', id }],
    }),
    unlockUser: builder.mutation<void, { id: string; password: string }>({
      query: ({ id, ...body }) => ({
        url: `/admin/users/${id}/unlock`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'AdminUserDetail', id }],
    }),
    forcePasswordReset: builder.mutation<void, { id: string; password: string }>({
      query: ({ id, ...body }) => ({
        url: `/admin/users/${id}/force-password-reset`,
        method: 'POST',
        body,
      }),
    }),
    resendVerification: builder.mutation<void, { id: string; password: string }>({
      query: ({ id, ...body }) => ({
        url: `/admin/users/${id}/resend-verification`,
        method: 'POST',
        body,
      }),
    }),
    listWorkspaces: builder.query<
      { items: AdminWorkspace[]; cursor?: string },
      { q?: string; tier?: string; cursor?: string; limit?: number }
    >({
      query: ({ q, tier, cursor, limit = 50 }) => ({
        url: '/admin/workspaces',
        params: { q, tier, cursor, limit },
      }),
      providesTags: ['AdminWorkspaces'],
    }),
    getAdminWorkspace: builder.query<AdminWorkspaceDetail, string>({
      query: (id) => ({ url: `/admin/workspaces/${id}` }),
      providesTags: (_result, _error, id) => [{ type: 'AdminWorkspaceDetail', id }],
    }),
    suspendWorkspace: builder.mutation<void, { id: string; password: string; reason?: string }>({
      query: ({ id, ...body }) => ({
        url: `/admin/workspaces/${id}/suspend`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'AdminWorkspaceDetail', id }],
    }),
    unsuspendWorkspace: builder.mutation<void, { id: string; password: string }>({
      query: ({ id, ...body }) => ({
        url: `/admin/workspaces/${id}/unsuspend`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'AdminWorkspaceDetail', id }],
    }),
    listAdminAudit: builder.query<
      { items: AdminAuditEntry[]; cursor?: string },
      { workspace?: string; type?: string; cursor?: string; limit?: number }
    >({
      query: ({ workspace, type, cursor, limit = 50 }) => ({
        url: '/admin/audit',
        params: { workspace, type, cursor, limit },
      }),
      providesTags: ['AdminAudit'],
    }),
    getSystemInfo: builder.query<SystemInfo, void>({
      query: () => ({ url: '/admin/system/superadmins' }),
      providesTags: ['SystemInfo'],
    }),
    getSystemHealth: builder.query<HealthCheck, void>({
      query: () => ({ url: '/admin/system/health' }),
      providesTags: ['SystemHealth'],
    }),
  }),
});

export const {
  useGetOverviewQuery,
  useListUsersQuery,
  useLazyListUsersQuery,
  useGetUserQuery,
  useLockUserMutation,
  useUnlockUserMutation,
  useForcePasswordResetMutation,
  useResendVerificationMutation,
  useListWorkspacesQuery,
  useLazyListWorkspacesQuery,
  useGetAdminWorkspaceQuery,
  useSuspendWorkspaceMutation,
  useUnsuspendWorkspaceMutation,
  useListAdminAuditQuery,
  useLazyListAdminAuditQuery,
  useGetSystemInfoQuery,
  useGetSystemHealthQuery,
} = adminApi;
