import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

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
} = contactsApi;
