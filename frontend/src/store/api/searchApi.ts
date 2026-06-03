import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

interface SearchResultItem {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  url: string;
}

interface SearchResultGroup {
  type: string;
  items: SearchResultItem[];
  totalHint: number;
}

interface SearchResponse {
  query: string;
  groups: SearchResultGroup[];
}

export type { SearchResultItem, SearchResultGroup, SearchResponse };

export const searchApi = createApi({
  reducerPath: 'searchApi',
  baseQuery: saleslerBaseQuery,
  endpoints: (builder) => ({
    search: builder.query<SearchResponse, { q: string; limit?: number }>({
      query: ({ q, limit = 5 }) => ({
        url: '/search',
        params: { q, limit },
      }),
    }),
  }),
});

export const { useLazySearchQuery } = searchApi;
