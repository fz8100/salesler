import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface Workspace {
  workspaceId: string;
  name: string;
  tier: string;
  role: 'owner' | 'admin' | 'member';
}

export interface InviteDetails {
  email: string;
  role: string;
  workspaceName: string;
  inviterName: string;
  expiresAt: string;
}

export const workspacesApi = createApi({
  reducerPath: 'workspacesApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Workspaces'],
  endpoints: (builder) => ({
    listWorkspaces: builder.query<Workspace[], void>({
      query: () => ({ url: '/workspaces' }),
      providesTags: ['Workspaces'],
    }),
    switchWorkspace: builder.mutation<
      { accessToken: string; expiresIn: number; user: unknown },
      { workspaceId: string }
    >({
      query: (body) => ({ url: '/auth/switch-workspace', method: 'POST', body }),
    }),
    getInvite: builder.query<InviteDetails, string>({
      query: (token) => ({ url: `/invites/${token}` }),
    }),
    acceptInvite: builder.mutation<void, string>({
      query: (token) => ({ url: `/invites/${token}/accept`, method: 'POST', body: {} }),
    }),
  }),
});

export const {
  useListWorkspacesQuery,
  useSwitchWorkspaceMutation,
  useGetInviteQuery,
  useAcceptInviteMutation,
} = workspacesApi;
