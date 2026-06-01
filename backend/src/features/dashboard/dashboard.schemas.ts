import { z } from 'zod';

export const snoozeSchema = z.object({
  duration: z.enum(['1d', '3d', '1w']),
});

export const preferencesUpdateSchema = z.object({
  timezone: z.string().min(1).max(100).optional(),
  briefEnabled: z.boolean().optional(),
  briefHour: z.number().int().min(0).max(23).optional(),
});

export const attentionQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(10).default(5),
});

export const activityQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(15),
});

export type SnoozeInput = z.infer<typeof snoozeSchema>;
export type PreferencesUpdateInput = z.infer<typeof preferencesUpdateSchema>;
export type AttentionQueryInput = z.infer<typeof attentionQuerySchema>;
export type ActivityQueryInput = z.infer<typeof activityQuerySchema>;
