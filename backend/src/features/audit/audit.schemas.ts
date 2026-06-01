import { z } from 'zod';

export const listAuditLogsSchema = z.object({
  limit: z.coerce.number().min(1).max(200).default(50),
  cursor: z.string().optional(),
  userId: z.string().optional(),
  eventType: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
});

export const exportAuditLogsSchema = z.object({
  userId: z.string().optional(),
  eventType: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
});

export const userActivitySchema = z.object({
  limit: z.coerce.number().min(1).max(100).default(30),
  cursor: z.string().optional(),
});
