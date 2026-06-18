import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface Email {
  emailId: string;
  threadId: string;
  subject: string;
  from: string;
  fromName?: string;
  snippet?: string;
  channel?: 'email' | 'slack' | 'twitter_dm' | 'linkedin_dm';
  isRead: boolean;
  isSalesEmail?: boolean;
  dealId?: string;
  dealName?: string;
  archivedAt?: string;
  snoozedUntil?: string;
  receivedAt: string;
}

export interface ThreadEmail {
  emailId: string;
  from: string;
  fromName?: string;
  to: string[];
  subject: string;
  bodyHtml?: string;
  bodyText?: string;
  snippet: string;
  direction: 'inbound' | 'outbound';
  isRead: boolean;
  dealId?: string;
  receivedAt: string;
  attachments?: {
    attachmentId: string;
    filename: string;
    contentType: string;
    size: number;
    s3Key: string;
  }[];
}

export interface SendEmailBody {
  to: string;
  subject: string;
  html: string;
  fromEmail: string;
  inReplyTo?: string;
  dealId?: string;
}

export const inboxApi = createApi({
  reducerPath: 'inboxApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Emails', 'Thread'],
  endpoints: (builder) => ({
    listEmails: builder.query<
      { emails: Email[]; cursor?: string },
      { q?: string; channel?: string; unread?: boolean; linked?: boolean; isSalesEmail?: boolean; cursor?: string; limit?: number }
    >({
      query: ({ q, channel, unread, linked, isSalesEmail, cursor, limit = 25 }) => ({
        url: '/email',
        params: {
          q,
          channel,
          unread: unread !== undefined ? String(unread) : undefined,
          linked: linked !== undefined ? String(linked) : undefined,
          isSalesEmail: isSalesEmail !== undefined ? String(isSalesEmail) : undefined,
          cursor,
          limit,
        },
      }),
      providesTags: ['Emails'],
    }),
    getThread: builder.query<{ emails: ThreadEmail[] }, string>({
      query: (threadId) => ({ url: `/email/threads/${threadId}` }),
      providesTags: (_result, _error, threadId) => [{ type: 'Thread', id: threadId }],
    }),
    getAttachmentUrl: builder.query<{ url: string }, { emailId: string; attachmentId: string }>({
      query: ({ emailId, attachmentId }) => ({ url: `/email/${emailId}/attachments/${attachmentId}` }),
    }),
    updateEmail: builder.mutation<void, { emailId: string; isRead?: boolean; dealId?: string | null }>({
      query: ({ emailId, ...body }) => ({
        url: `/email/${emailId}`,
        method: 'PATCH',
        body,
      }),
      invalidatesTags: ['Emails'],
    }),
    sendEmail: builder.mutation<void, SendEmailBody>({
      query: (body) => ({ url: '/email/send', method: 'POST', body }),
    }),
    // S9.06: Archive
    archiveEmail: builder.mutation<void, string>({
      query: (emailId) => ({ url: `/email/${emailId}/archive`, method: 'POST', body: {} }),
      invalidatesTags: ['Emails'],
    }),
    // S9.07: Snooze
    snoozeEmail: builder.mutation<void, { emailId: string; until: string }>({
      query: ({ emailId, until }) => ({
        url: `/email/${emailId}/snooze`,
        method: 'POST',
        body: { until },
      }),
      invalidatesTags: ['Emails'],
    }),
    // S9.08: Unlink deal
    unlinkDeal: builder.mutation<void, string>({
      query: (emailId) => ({ url: `/email/${emailId}/deal`, method: 'DELETE' }),
      invalidatesTags: ['Emails'],
    }),
    // S11.09: Classification feedback
    submitClassificationFeedback: builder.mutation<
      { success: boolean },
      { emailId: string; correctedClass: 'sales' | 'not_sales' }
    >({
      query: ({ emailId, correctedClass }) => ({
        url: `/email/${emailId}/feedback`,
        method: 'POST',
        body: { correctedClass },
      }),
    }),
    // S9.10: Create deal from conversation
    createDealFromEmail: builder.mutation<
      { deal: { dealId: string; name: string } },
      { emailId: string; name?: string; stage?: string }
    >({
      query: ({ emailId, ...body }) => ({
        url: `/email/${emailId}/deal`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Emails'],
    }),
  }),
});

export const {
  useListEmailsQuery,
  useLazyListEmailsQuery,
  useGetThreadQuery,
  useUpdateEmailMutation,
  useSendEmailMutation,
  useArchiveEmailMutation,
  useSnoozeEmailMutation,
  useUnlinkDealMutation,
  useCreateDealFromEmailMutation,
  useSubmitClassificationFeedbackMutation,
  useLazyGetAttachmentUrlQuery,
} = inboxApi;
