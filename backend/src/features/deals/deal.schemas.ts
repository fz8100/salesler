import { z } from 'zod';

export const createDealSchema = z.object({
  name: z.string().min(1).max(200).trim(),
  value: z.number().int().min(0).default(0),
  stage: z.string().min(1).optional(),
  contactId: z.string().optional(),
  contactName: z.string().max(200).optional(),
  contactEmail: z.string().email().optional(),
  companyId: z.string().optional(),
  companyName: z.string().max(200).optional(),
  closeDate: z.string().optional(),
  tags: z.array(z.string().max(50)).max(20).default([]),
  notes: z.string().max(10000).optional(),
  source: z.enum(['manual', 'chrome_extension']).optional(),
});

export type CreateDealInput = z.infer<typeof createDealSchema>;

export const updateDealSchema = z.object({
  name: z.string().min(1).max(200).trim().optional(),
  value: z.number().int().min(0).optional(),
  stage: z.string().min(1).optional(),
  contactId: z.string().optional(),
  contactName: z.string().max(200).optional(),
  companyId: z.string().optional(),
  companyName: z.string().max(200).optional(),
  closeDate: z.string().optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  notes: z.string().max(10000).optional(),
});

export type UpdateDealInput = z.infer<typeof updateDealSchema>;

export const closeDealSchema = z.object({
  result: z.enum(['won', 'lost']),
  reason: z.string().max(500).optional(),
});

export type CloseDealInput = z.infer<typeof closeDealSchema>;

export const addNoteSchema = z.object({
  body: z.string().min(1).max(10000).trim(),
});

export type AddNoteInput = z.infer<typeof addNoteSchema>;

export const listDealsQuerySchema = z.object({
  q: z.string().optional(),
  stage: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
});

export type ListDealsQuery = z.infer<typeof listDealsQuerySchema>;

export const createStageSchema = z.object({
  name: z.string().min(1).max(50).trim(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#94a3b8'),
});

export type CreateStageInput = z.infer<typeof createStageSchema>;

export const updateStageSchema = z.object({
  name: z.string().min(1).max(50).trim().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});

export type UpdateStageInput = z.infer<typeof updateStageSchema>;

export const reorderStagesSchema = z.object({
  stageIds: z.array(z.string()).min(1),
});

export type ReorderStagesInput = z.infer<typeof reorderStagesSchema>;

export const snoozeDealSchema = z.object({
  until: z.string().datetime(),
});

export type SnoozeDealInput = z.infer<typeof snoozeDealSchema>;

export const bulkUpdateSchema = z.object({
  dealIds: z.array(z.string()).min(1).max(100),
  updates: z.object({
    stage: z.string().optional(),
    ownerId: z.string().optional(),
    ownerName: z.string().optional(),
    tags: z.array(z.string().max(50)).max(20).optional(),
  }),
});

export type BulkUpdateInput = z.infer<typeof bulkUpdateSchema>;

export const bulkDeleteSchema = z.object({
  dealIds: z.array(z.string()).min(1).max(100),
});

export type BulkDeleteInput = z.infer<typeof bulkDeleteSchema>;
