import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface OnboardingProgress {
  step: number;
  completed: boolean;
  completedAt?: string;
}

export const onboardingApi = createApi({
  reducerPath: 'onboardingApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Onboarding'],
  endpoints: (builder) => ({
    getOnboarding: builder.query<OnboardingProgress, void>({
      query: () => ({ url: '/onboarding' }),
      providesTags: ['Onboarding'],
    }),
    advanceOnboarding: builder.mutation<{ step: number; completed: boolean }, void>({
      query: () => ({ url: '/onboarding/advance', method: 'POST', body: {} }),
      invalidatesTags: ['Onboarding'],
    }),
    completeOnboarding: builder.mutation<void, void>({
      query: () => ({ url: '/onboarding/complete', method: 'POST', body: {} }),
      invalidatesTags: ['Onboarding'],
    }),
    startSync: builder.mutation<{ status: string }, void>({
      query: () => ({ url: '/onboarding/start-sync', method: 'POST', body: {} }),
    }),
    submitFeedback: builder.mutation<void, { rating: number; comment?: string }>({
      query: (body) => ({ url: '/onboarding/feedback', method: 'POST', body }),
    }),
  }),
});

export const {
  useGetOnboardingQuery,
  useAdvanceOnboardingMutation,
  useCompleteOnboardingMutation,
  useStartSyncMutation,
  useSubmitFeedbackMutation,
} = onboardingApi;
