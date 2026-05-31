import { z } from 'zod';

export const createInviteSchema = z.object({
  email: z.string().email().toLowerCase().trim(),
  role: z.enum(['owner', 'member']).default('member'),
  personalMessage: z.string().max(280).optional(),
});

export type CreateInviteInput = z.infer<typeof createInviteSchema>;

export const updateMemberRoleSchema = z.object({
  role: z.enum(['owner', 'member']),
});

export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
