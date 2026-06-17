export type ProposalTemplate = 'service' | 'project' | 'retainer';
export type ProposalStatus = 'generating' | 'draft' | 'ready' | 'sent' | 'viewed' | 'accepted' | 'signed' | 'rejected' | 'expired';
export type PricingMode = 'itemized' | 'fixed' | 'hourly';
export type ProposalTone = 'professional' | 'friendly' | 'direct' | 'detailed';

export type ProposalSectionType =
  // Common
  | 'executive_summary' | 'investment' | 'terms' | 'next_steps'
  // Service
  | 'about_you' | 'understanding' | 'scope_of_service' | 'deliverables'
  | 'timeline_milestones' | 'why_work_with_me'
  // Project
  | 'project_overview' | 'approach' | 'timeline_phases' | 'team'
  | 'risks_assumptions' | 'acceptance_criteria'
  // Retainer
  | 'service_description' | 'monthly_deliverables' | 'sla_response_times'
  | 'contract_terms' | 'out_of_scope'
  // Legacy backward compat
  | 'cover' | 'text' | 'pricing' | 'signature';

export const TEMPLATE_SECTIONS: Record<ProposalTemplate, ProposalSectionType[]> = {
  service: [
    'executive_summary', 'about_you', 'understanding', 'scope_of_service',
    'deliverables', 'timeline_milestones', 'investment', 'why_work_with_me', 'next_steps', 'terms',
  ],
  project: [
    'executive_summary', 'project_overview', 'approach', 'deliverables',
    'timeline_phases', 'investment', 'team', 'risks_assumptions', 'acceptance_criteria', 'terms',
  ],
  retainer: [
    'executive_summary', 'service_description', 'monthly_deliverables',
    'sla_response_times', 'investment', 'contract_terms', 'out_of_scope', 'next_steps', 'terms',
  ],
};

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
  subtotalCents?: number;
  totalCents: number;
  notes?: string;
}

export interface ProposalContentBlock {
  id: string;
  type: 'text' | 'heading' | 'chart/bar' | 'chart/donut' | 'chart/funnel'
     | 'table' | 'metric-grid' | 'timeline' | 'callout' | 'comparison' | 'pricing' | 'terms';
  content?: string;
  chartData?: { labels: string[]; datasets: { name: string; values: number[]; color?: string }[]; title?: string; note?: string };
  tableData?: { headers: string[]; rows: string[][]; caption?: string };
  metrics?: { label: string; value: string; trend?: string; trendValue?: string }[];
  timelineItems?: { date: string; title: string; description?: string }[];
  calloutVariant?: 'info' | 'success' | 'warning' | 'highlight';
  comparisonColumns?: { heading: string; items: string[] }[];
  layout?: 'full' | 'two-column' | 'centered';
}

export interface ProposalSection {
  id: string;
  type: ProposalSectionType;
  title: string;
  content: string; // markdown (legacy — use blocks for new content)
  blocks?: ProposalContentBlock[];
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
  scrollDepth?: number; // 0-100 percentage
  timeOnPageMs?: number;
  createdAt: string;
}

export interface ProposalTemplateRecord {
  templateId: string;
  workspaceId: string;
  name: string;
  description?: string;
  baseTemplate: ProposalTemplate;
  tone: ProposalTone;
  sections: Omit<ProposalSection, 'id'>[]; // section type + title + content skeleton
  pricing?: Omit<ProposalPricing, 'lineItems'> & { lineItems: Omit<PricingLineItem, 'id'>[] };
  usageCount: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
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
