import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

interface SignProposalArgs {
  token: string;
  name: string;
  email: string;
  jobTitle?: string;
  signatureBase64: string;
}

interface DeclineProposalArgs {
  token: string;
  reason?: string;
}

export const publicProposalApi = createApi({
  reducerPath: 'publicProposalApi',
  baseQuery: fetchBaseQuery({
    baseUrl: process.env.NEXT_PUBLIC_API_URL ?? '',
  }),
  endpoints: (builder) => ({
    signProposal: builder.mutation<void, SignProposalArgs>({
      query: ({ token, ...body }) => ({
        url: `/p/${token}/sign`,
        method: 'POST',
        body,
      }),
    }),
    declineProposal: builder.mutation<void, DeclineProposalArgs>({
      query: ({ token, ...body }) => ({
        url: `/p/${token}/decline`,
        method: 'POST',
        body: { reason: body.reason || undefined },
      }),
    }),
    // S12.07: Scroll depth tracking
    recordScrollDepth: builder.mutation<void, { token: string; scrollDepth: number; timeOnPageMs: number }>({
      query: ({ token, ...body }) => ({
        url: `/p/${token}/scroll-depth`,
        method: 'POST',
        body,
      }),
    }),
    recordViewEvent: builder.mutation<void, { token: string; type?: string }>({
      query: ({ token, ...body }) => ({
        url: `/p/${token}/view-event`,
        method: 'POST',
        body: body.type ? body : undefined,
      }),
    }),
  }),
});

export const {
  useSignProposalMutation,
  useDeclineProposalMutation,
  useRecordScrollDepthMutation,
  useRecordViewEventMutation,
} = publicProposalApi;
