export type ProposalTemplate = 'service' | 'project' | 'retainer';
export type ProposalStatus = 'generating' | 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected';
export type PricingMode = 'itemized' | 'fixed' | 'hourly';
export type ProposalTone = 'professional' | 'friendly' | 'direct' | 'detailed';

export interface PricingLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number; // quantity * unitPriceCents
}

export interface ProposalPricing {
  mode: PricingMode;
  lineItems: PricingLineItem[];
  fixedPriceCents?: number;
  hourlyRateCents?: number;
  estimatedHours?: number;
  taxPercent?: number;
  discountCents?: number;
  subtotalCents: number;
  totalCents: number;
  notes?: string;
}

export interface ProposalSection {
  id: string;
  type: 'cover' | 'text' | 'pricing' | 'terms' | 'signature';
  title: string;
  content: string; // markdown
  order: number;
}

export interface ProposalRecord {
  proposalId: string;
  workspaceId: string;
  title: string;
  template: ProposalTemplate;
  status: ProposalStatus;
  tone: ProposalTone;
  brief?: string;
  contactId?: string;
  contactName?: string;
  contactEmail?: string;
  dealId?: string;
  dealName?: string;
  sections: ProposalSection[];
  pricing: ProposalPricing;
  sentAt?: string;
  sentTo?: string;
  sentToName?: string;
  shareToken?: string;
  shareExpiresAt?: string;
  viewCount: number;
  lastViewedAt?: string;
  acceptedAt?: string;
  acceptedBy?: string;
  rejectedAt?: string;
  rejectionReason?: string;
  generationError?: string;
  aiModel?: string;
  aiCostCents?: number;
  _search: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalShareRecord {
  token: string;
  proposalId: string;
  workspaceId: string;
  recipientEmail: string;
  recipientName?: string;
  expiresAt: string; // ISO
  revoked: boolean;
  createdAt: string;
}

export interface ProposalViewEventRecord {
  eventId: string;
  proposalId: string;
  workspaceId: string;
  token: string;
  ip?: string;
  userAgent?: string;
  referrer?: string;
  createdAt: string;
}

export interface ProposalAcceptanceRecord {
  proposalId: string;
  workspaceId: string;
  signerName: string;
  signerEmail: string;
  signerTitle?: string;
  signatureBase64: string;
  signatureS3Key?: string;
  signedPdfS3Key?: string;
  ip?: string;
  userAgent?: string;
  createdAt: string;
}
