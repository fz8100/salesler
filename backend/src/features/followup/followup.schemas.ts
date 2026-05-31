import { z } from 'zod';

export const draftFollowupSchema = z
  .object({
    dealId: z.string().optional(),
    threadId: z.string().optional(),
    tone: z.enum(['formal', 'friendly', 'casual']).default('friendly'),
    length: z.enum(['short', 'medium', 'long']).default('medium'),
  })
  .refine((data) => data.dealId !== undefined || data.threadId !== undefined, {
    message: 'At least one of dealId or threadId is required',
  });

export const refineFollowupSchema = z.object({
  currentDraft: z.string().min(1).max(10000),
  action: z.enum(['shorter', 'longer', 'formal', 'casual', 'address_objection', 'regenerate']),
  objectionText: z.string().max(500).optional(),
  dealId: z.string().optional(),
  threadId: z.string().optional(),
  tone: z.enum(['formal', 'friendly', 'casual']).default('friendly'),
  length: z.enum(['short', 'medium', 'long']).default('medium'),
});

export type DraftFollowupInput = z.infer<typeof draftFollowupSchema>;
export type RefineFollowupInput = z.infer<typeof refineFollowupSchema>;
