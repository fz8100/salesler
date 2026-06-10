import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery, type ApiError } from '../baseQuery';

export interface Contact {
  contactId: string;
  firstName: string;
  lastName: string;
  displayName: string;
  email: string;
  phone?: string;
  title?: string;
  companyName?: string;
  notes?: string;
  tags: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface Company {
  companyId: string;
  name: string;
  domain?: string;
  website?: string;
  industry?: string;
  notes?: string;
  peopleCount: number;
  tags: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface CreateContactBody {
  firstName: string;
  lastName?: string;
  email: string;
  phone?: string;
  title?: string;
  companyName?: string;
  notes?: string;
}

export interface UpdateContactBody {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  title?: string;
  companyName?: string;
  notes?: string;
}

export interface CreateCompanyBody {
  name: string;
  domain?: string;
  website?: string;
  industry?: string;
  notes?: string;
}

export interface UpdateCompanyBody {
  name?: string;
  domain?: string;
  website?: string;
  industry?: string;
  notes?: string;
}

export interface ContactDeal {
  dealId: string;
  name: string;
  value: number;
  stage: string;
  stageName: string;
  status: 'open' | 'won' | 'lost';
  createdAt: string;
}

export interface ContactActivity {
  activityId: string;
  type: string;
  body?: string;
  userName?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface ContactProposal {
  proposalId: string;
  title: string;
  status: 'draft' | 'generating' | 'ready' | 'sent' | 'viewed' | 'accepted' | 'signed' | 'declined' | 'rejected' | 'expired';
  dealId?: string;
  dealName?: string;
  createdAt: string;
}

export const contactsApi = createApi({
  reducerPath: 'contactsApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Contacts', 'ContactDetail', 'Companies', 'CompanyDetail'],
  endpoints: (builder) => ({
    listContacts: builder.query<
      { contacts: Contact[]; cursor?: string },
      { q?: string; cursor?: string; limit?: number }
    >({
      query: ({ q, cursor, limit = 50 }) => ({
        url: '/contacts',
        params: { q, cursor, limit },
      }),
      providesTags: ['Contacts'],
    }),
    getContact: builder.query<Contact, string>({
      query: (id) => ({ url: `/contacts/${id}` }),
      providesTags: (_result, _error, id) => [{ type: 'ContactDetail', id }],
    }),
    createContact: builder.mutation<{ contactId: string }, CreateContactBody>({
      query: (body) => ({ url: '/contacts', method: 'POST', body }),
      invalidatesTags: ['Contacts'],
    }),
    updateContact: builder.mutation<Contact, { id: string; body: UpdateContactBody }>({
      query: ({ id, body }) => ({ url: `/contacts/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_result, _error, { id }) => ['Contacts', { type: 'ContactDetail', id }],
    }),
    deleteContact: builder.mutation<void, string>({
      query: (id) => ({ url: `/contacts/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Contacts'],
    }),
    listCompanies: builder.query<
      { companies: Company[]; cursor?: string },
      { q?: string; cursor?: string; limit?: number }
    >({
      query: ({ q, cursor, limit = 50 }) => ({
        url: '/companies',
        params: { q, cursor, limit },
      }),
      providesTags: ['Companies'],
    }),
    getCompany: builder.query<Company, string>({
      query: (id) => ({ url: `/companies/${id}` }),
      providesTags: (_result, _error, id) => [{ type: 'CompanyDetail', id }],
    }),
    createCompany: builder.mutation<{ companyId: string }, CreateCompanyBody>({
      query: (body) => ({ url: '/companies', method: 'POST', body }),
      invalidatesTags: ['Companies'],
    }),
    updateCompany: builder.mutation<Company, { id: string; body: UpdateCompanyBody }>({
      query: ({ id, body }) => ({ url: `/companies/${id}`, method: 'PATCH', body }),
      invalidatesTags: (_result, _error, { id }) => ['Companies', { type: 'CompanyDetail', id }],
    }),
    deleteCompany: builder.mutation<void, string>({
      query: (id) => ({ url: `/companies/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Companies'],
    }),
    addContactNote: builder.mutation<{ content: string; createdAt: string }, { id: string; content: string }>({
      query: ({ id, content }) => ({ url: `/contacts/${id}/notes`, method: 'POST', body: { content } }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'ContactDetail', id }],
    }),
    updateContactTags: builder.mutation<{ tags: string[] }, { id: string; tags: string[] }>({
      query: ({ id, tags }) => ({ url: `/contacts/${id}/tags`, method: 'PUT', body: { tags } }),
      invalidatesTags: (_result, _error, { id }) => [{ type: 'ContactDetail', id }, 'Contacts'],
    }),
    bulkDeleteContacts: builder.mutation<{ deleted: number }, string[]>({
      query: (ids) => ({ url: '/contacts/bulk-delete', method: 'POST', body: { ids } }),
      invalidatesTags: ['Contacts'],
    }),
    // Contact sub-resources
    getContactDeals: builder.query<{ deals: ContactDeal[] }, string>({
      query: (id) => ({ url: `/contacts/${id}/deals` }),
    }),
    getContactActivity: builder.query<{ activities: ContactActivity[] }, { id: string; limit?: number }>({
      query: ({ id, limit = 20 }) => ({
        url: `/contacts/${id}/activity`,
        params: { limit },
      }),
    }),
    getContactProposals: builder.query<{ proposals: ContactProposal[] }, string>({
      query: (id) => ({ url: `/contacts/${id}/proposals` }),
    }),
    exportContacts: builder.mutation<string, void>({
      queryFn: async (_arg, api) => {
        const state = api.getState() as { auth: { accessToken: string | null } };
        const token = state.auth.accessToken;
        const apiUrl = process.env.NEXT_PUBLIC_API_URL;
        try {
          const res = await fetch(`${apiUrl}/contacts/export`, {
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
  useListContactsQuery,
  useLazyListContactsQuery,
  useGetContactQuery,
  useCreateContactMutation,
  useUpdateContactMutation,
  useDeleteContactMutation,
  useListCompaniesQuery,
  useLazyListCompaniesQuery,
  useGetCompanyQuery,
  useCreateCompanyMutation,
  useUpdateCompanyMutation,
  useDeleteCompanyMutation,
  useAddContactNoteMutation,
  useUpdateContactTagsMutation,
  useBulkDeleteContactsMutation,
  useGetContactDealsQuery,
  useGetContactActivityQuery,
  useGetContactProposalsQuery,
  useExportContactsMutation,
} = contactsApi;
