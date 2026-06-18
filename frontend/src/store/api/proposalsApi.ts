import { createApi } from '@reduxjs/toolkit/query/react';
import { saleslerBaseQuery } from '../baseQuery';

export interface ProposalSection {
  sectionId: string;
  title: string;
  content: string;
  order: number;
}

export interface Proposal {
  proposalId: string;
  title: string;
  status: 'draft' | 'generating' | 'ready' | 'sent' | 'viewed' | 'accepted' | 'signed' | 'declined' | 'rejected' | 'expired';
  dealId?: string;
  dealName?: string;
  contactName?: string;
  contactEmail?: string;
  shareUrl?: string;
  sentAt?: string;
  viewedAt?: string;
  acceptedAt?: string;
  declinedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalDetail extends Proposal {
  sections: ProposalSection[];
  template: string;
}

export interface ProposalStats {
  total: number;
  sent: number;
  viewed: number;
  accepted: number;
  winRate: number;
}

// S12.03: Proposal template types
export interface ProposalTemplate {
  templateId: string;
  name: string;
  description?: string;
  baseTemplate: string;
  tone: string;
  usageCount: number;
  createdAt: string;
  sections?: { title: string; content?: string }[];
}

export interface CreateFromTemplateArgs {
  templateId: string;
  title: string;
  tone?: 'professional' | 'friendly' | 'direct' | 'detailed';
  contactName?: string;
  contactEmail?: string;
  contactId?: string;
  dealId?: string;
  dealName?: string;
  pricing: {
    mode: 'itemized' | 'fixed' | 'hourly';
    lineItems: Array<{ description: string; quantity: number; unitPriceCents: number; totalCents: number }>;
    fixedPriceCents?: number;
    hourlyRateCents?: number;
    estimatedHours?: number;
    taxPercent?: number;
    discountCents?: number;
    totalCents: number;
  };
}

export interface GenerateProposalBody {
  title: string;
  template: string;
  contactId?: string;
  contactEmail?: string;
  contactName?: string;
  dealId?: string;
  brief?: string;
  tone?: string;
  pricingMode?: 'fixed' | 'hourly' | 'none';
  lineItems?: { description: string; quantity: number; unitPrice: number }[];
  fixedPrice?: number;
  hourlyRate?: number;
  estimatedHours?: number;
}

export const proposalsApi = createApi({
  reducerPath: 'proposalsApi',
  baseQuery: saleslerBaseQuery,
  tagTypes: ['Proposals', 'ProposalDetail', 'ProposalTemplates'],
  endpoints: (builder) => ({
    listProposals: builder.query<
      { proposals: Proposal[] },
      { q?: string; status?: string; cursor?: string; limit?: number }
    >({
      query: ({ q, status, cursor, limit = 50 }) => ({
        url: '/proposals',
        params: { q, status, cursor, limit, sort: 'recent' },
      }),
      providesTags: ['Proposals'],
    }),
    getProposalStats: builder.query<ProposalStats, void>({
      query: () => ({ url: '/proposals/stats' }),
      transformResponse: (res: { stats: ProposalStats }) => res.stats,
      providesTags: ['Proposals'],
    }),
    getProposal: builder.query<ProposalDetail, string>({
      query: (id) => ({ url: `/proposals/${id}` }),
      transformResponse: (res: { proposal: ProposalDetail }) => res.proposal,
      providesTags: (_result, _error, id) => [{ type: 'ProposalDetail', id }],
    }),
    generateProposal: builder.mutation<{ proposalId: string }, GenerateProposalBody>({
      query: (body) => ({ url: '/proposals/generate', method: 'POST', body }),
      transformResponse: (res: { proposal: { proposalId: string } }) => ({
        proposalId: res.proposal.proposalId,
      }),
      invalidatesTags: ['Proposals'],
    }),
    updateProposalTitle: builder.mutation<void, { id: string; title: string }>({
      query: ({ id, title }) => ({ url: `/proposals/${id}`, method: 'PATCH', body: { title } }),
      invalidatesTags: (_result, _error, { id }) => ['Proposals', { type: 'ProposalDetail', id }],
    }),
    updateProposalSection: builder.mutation<void, { proposalId: string; sectionId: string; content: string }>({
      query: ({ proposalId, sectionId, content }) => ({
        url: `/proposals/${proposalId}/sections/${sectionId}`,
        method: 'PATCH',
        body: { content },
      }),
      invalidatesTags: (_result, _error, { proposalId }) => [{ type: 'ProposalDetail', id: proposalId }],
    }),
    sendProposal: builder.mutation<
      { shareUrl: string },
      { proposalId: string; recipientEmail: string; recipientName?: string }
    >({
      query: ({ proposalId, ...body }) => ({
        url: `/proposals/${proposalId}/send`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_result, _error, { proposalId }) => [
        'Proposals',
        { type: 'ProposalDetail', id: proposalId },
      ],
    }),
    duplicateProposal: builder.mutation<{ proposalId: string }, string>({
      query: (id) => ({ url: `/proposals/${id}/duplicate`, method: 'POST', body: {} }),
      transformResponse: (res: { proposal: { proposalId: string } }) => ({
        proposalId: res.proposal.proposalId,
      }),
      invalidatesTags: ['Proposals'],
    }),
    deleteProposal: builder.mutation<void, string>({
      query: (id) => ({ url: `/proposals/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Proposals'],
    }),
    suggestProposalTitle: builder.mutation<
      { titles?: string[]; suggestions?: string[] },
      { contactName?: string; template?: string; dealId?: string }
    >({
      query: (body) => ({ url: '/proposals/suggest-title', method: 'POST', body }),
    }),
    aiEditSection: builder.mutation<
      { content: string },
      { proposalId: string; sectionId: string; prompt: string }
    >({
      query: ({ proposalId, ...body }) => ({
        url: `/proposals/${proposalId}/ai-edit`,
        method: 'POST',
        body,
      }),
    }),

    // S12.03: Proposal templates
    listTemplates: builder.query<ProposalTemplate[], void>({
      query: () => ({ url: '/proposals/templates' }),
      transformResponse: (res: { templates: ProposalTemplate[] }) => res.templates,
      providesTags: ['ProposalTemplates'],
    }),
    saveAsTemplate: builder.mutation<ProposalTemplate, { proposalId: string; name: string; description?: string }>({
      query: (body) => ({ url: '/proposals/templates', method: 'POST', body }),
      transformResponse: (res: { template: ProposalTemplate }) => res.template,
      invalidatesTags: ['ProposalTemplates'],
    }),
    deleteTemplate: builder.mutation<void, string>({
      query: (id) => ({ url: `/proposals/templates/${id}`, method: 'DELETE' }),
      invalidatesTags: ['ProposalTemplates'],
    }),

    // Create proposal from template
    createFromTemplate: builder.mutation<{ proposalId: string }, CreateFromTemplateArgs>({
      query: (body) => ({
        url: '/proposals/create-from-template',
        method: 'POST',
        body,
      }),
      transformResponse: (res: { proposal: { proposalId: string } }) => res.proposal,
      invalidatesTags: ['Proposals'],
    }),
  }),
});

export const {
  useListProposalsQuery,
  useLazyGetProposalQuery,
  useGetProposalStatsQuery,
  useGetProposalQuery,
  useGenerateProposalMutation,
  useUpdateProposalTitleMutation,
  useUpdateProposalSectionMutation,
  useSendProposalMutation,
  useDuplicateProposalMutation,
  useDeleteProposalMutation,
  useSuggestProposalTitleMutation,
  useAiEditSectionMutation,
  useListTemplatesQuery,
  useSaveAsTemplateMutation,
  useDeleteTemplateMutation,
  useCreateFromTemplateMutation,
} = proposalsApi;
