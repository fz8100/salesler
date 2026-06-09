import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface Email {
  emailId: string;
  threadId: string;
  subject: string;
  fromEmail: string;
  fromName?: string;
  snippet?: string;
  isRead: boolean;
  dealId?: string;
  dealName?: string;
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
      { q?: string; filter?: string; cursor?: string; limit?: number }
    >({
      query: ({ q, filter, cursor, limit = 25 }) => ({
        url: '/email',
        params: { q, filter, cursor, limit },
      }),
      providesTags: ['Emails'],
    }),
    getThread: builder.query<{ emails: ThreadEmail[] }, string>({
      query: (threadId) => ({ url: `/email/threads/${threadId}` }),
      providesTags: (_result, _error, threadId) => [{ type: 'Thread', id: threadId }],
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
  }),
});

export const {
  useListEmailsQuery,
  useLazyListEmailsQuery,
  useGetThreadQuery,
  useUpdateEmailMutation,
  useSendEmailMutation,
} = inboxApi;
