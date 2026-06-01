import { z } from 'zod';

export const listWorkspacesSchema = z.object({
  q: z.string().max(200).optional(),
  tier: z.enum(['free', 'solo', 'pro', 'team']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const listUsersSchema = z.object({
  q: z.string().max(200).optional(),
  verified: z.enum(['true', 'false']).optional(),
  locked: z.enum(['true', 'false']).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const adminAuditSchema = z.object({
  type: z.string().max(100).optional(),
  actor: z.string().max(200).optional(),
  workspace: z.string().max(200).optional(),
  actorType: z.enum(['user', 'superadmin', 'system']).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const suspendWorkspaceSchema = z.object({
  password: z.string().min(1),
  reason: z.string().min(1).max(500),
});

export const unsuspendWorkspaceSchema = z.object({
  password: z.string().min(1),
});

export const lockUserSchema = z.object({
  password: z.string().min(1),
  reason: z.string().min(1).max(500),
});

export const unlockUserSchema = z.object({
  password: z.string().min(1),
});

export const forcePasswordResetSchema = z.object({
  password: z.string().min(1),
});

export const resendVerificationSchema = z.object({
  password: z.string().min(1),
});
