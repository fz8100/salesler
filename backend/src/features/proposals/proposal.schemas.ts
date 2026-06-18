import { z } from 'zod';

const lineItemSchema = z.object({
  id: z.string(),
  description: z.string().min(1).max(200),
  quantity: z.number().min(0),
  unitPriceCents: z.number().min(0),
  totalCents: z.number().min(0),
});

const pricingSchema = z.object({
  mode: z.enum(['itemized', 'fixed', 'hourly']),
  lineItems: z.array(lineItemSchema).default([]),
  fixedPriceCents: z.number().min(0).optional(),
  hourlyRateCents: z.number().min(0).optional(),
  estimatedHours: z.number().min(0).optional(),
  taxPercent: z.number().min(0).max(100).optional(),
  discountCents: z.number().min(0).optional(),
  subtotalCents: z.number().min(0).optional(),
  totalCents: z.number().min(0),
  notes: z.string().max(500).optional(),
});

export const generateProposalSchema = z.object({
  title: z.string().min(1).max(200),
  template: z.enum(['service', 'project', 'retainer']),
  tone: z.enum(['professional', 'friendly', 'direct', 'detailed']).default('professional'),
  brief: z.string().min(20).max(5000),
  pricing: pricingSchema,
  contactId: z.string().optional(),
  contactName: z.string().max(200).optional(),
  contactEmail: z.string().email().optional(),
  dealId: z.string().optional(),
  dealName: z.string().max(200).optional(),
  timeline: z.string().max(500).optional(),
  specialTerms: z.string().max(1000).optional(),
});
export type GenerateProposalInput = z.infer<typeof generateProposalSchema>;

export const updateProposalSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  contactId: z.string().optional(),
  contactName: z.string().max(200).optional(),
  contactEmail: z.string().email().optional(),
  dealId: z.string().optional(),
  dealName: z.string().max(200).optional(),
  status: z.enum(['draft', 'accepted', 'rejected']).optional(), // manual override
});
export type UpdateProposalInput = z.infer<typeof updateProposalSchema>;

export const updateSectionSchema = z.object({
  content: z.string().max(20000),
  title: z.string().min(1).max(200).optional(),
});
export type UpdateSectionInput = z.infer<typeof updateSectionSchema>;

export const aiEditSectionSchema = z.object({
  sectionId: z.string(),
  prompt: z.string().min(1).max(1000),
});
export type AiEditSectionInput = z.infer<typeof aiEditSectionSchema>;

export const sendProposalSchema = z.object({
  recipientEmail: z.string().email(),
  recipientName: z.string().max(200).optional(),
  personalMessage: z.string().max(2000).optional(),
  subject: z.string().max(200).optional(),
  trackViews: z.boolean().default(true),
  expiryDays: z.number().min(1).max(365).default(30),
});
export type SendProposalInput = z.infer<typeof sendProposalSchema>;

export const suggestTitleSchema = z.object({
  dealId: z.string().optional(),
  contactName: z.string().optional(),
  brief: z.string().max(500).optional(),
});

export const listProposalsQuerySchema = z.object({
  status: z.enum(['draft', 'sent', 'viewed', 'accepted', 'rejected', 'generating']).optional(),
  search: z.string().max(200).optional(),
  sort: z.enum(['recent', 'activity', 'value', 'oldest']).default('recent'),
  limit: z.coerce.number().min(1).max(100).default(50),
  cursor: z.string().optional(),
});

export const signProposalSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email(),
  title: z.string().max(200).optional(),
  signatureBase64: z.string().min(1).max(200_000),
  agreed: z.literal(true),
});

export const declineProposalSchema = z.object({
  reason: z.string().max(1000).optional(),
});

// S12.03: Proposal template schemas
export const createTemplateSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().max(500).optional(),
  proposalId: z.string().min(1), // Save from existing proposal
});
export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;

export const createFromTemplateSchema = z.object({
  templateId: z.string().min(1),
  title: z.string().min(1).max(200),
  tone: z.enum(['professional', 'friendly', 'direct', 'detailed']).default('professional'),
  contactName: z.string().max(200).optional(),
  contactEmail: z.string().email().optional(),
  contactId: z.string().optional(),
  dealId: z.string().optional(),
  dealName: z.string().max(200).optional(),
  pricing: pricingSchema,
});
export type CreateFromTemplateInput = z.infer<typeof createFromTemplateSchema>;
