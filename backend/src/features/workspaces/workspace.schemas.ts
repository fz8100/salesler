import { z } from 'zod';

export const createWorkspaceSchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
});

export const updateWorkspaceSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z.string().min(1).max(50).optional(),
  emailSignature: z.string().max(2000).optional(),
  followupDefaultTone: z.enum(['formal', 'friendly', 'casual']).optional(),
  followupDefaultLength: z.enum(['short', 'medium', 'long']).optional(),
});

export const switchWorkspaceSchema = z.object({
  workspaceId: z.string().min(1),
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
