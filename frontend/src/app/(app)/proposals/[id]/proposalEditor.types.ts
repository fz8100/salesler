export interface ProposalSection {
  id: string;
  type: string;
  title: string;
  content: string;
  order: number;
}

export interface ProposalDetail {
  proposalId: string;
  title: string;
  template: string;
  status: 'generating' | 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected';
  contactName?: string;
  contactEmail?: string;
  dealName?: string;
  dealId?: string;
  sections: ProposalSection[];
  pricing: {
    totalCents: number;
    mode?: string;
    lineItems?: Array<{ description: string; quantity: number; unitPriceCents: number; totalCents: number }>;
  };
  viewCount: number;
  sentAt?: string;
  acceptedAt?: string;
  acceptedBy?: string;
  shareToken?: string;
}

export type SaveStatus = 'unsaved' | 'saving' | 'saved';
