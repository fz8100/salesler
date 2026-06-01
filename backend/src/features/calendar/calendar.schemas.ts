import { z } from 'zod';

export const configUpdateSchema = z.object({
  selectedCalendarIds: z.array(z.string().min(1).max(500)).min(1).max(20),
});

export type ConfigUpdateInput = z.infer<typeof configUpdateSchema>;

export const linkDealSchema = z.object({
  dealId: z.string().min(1).max(100),
});

export type LinkDealInput = z.infer<typeof linkDealSchema>;

export const eventsQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
});

export type EventsQueryInput = z.infer<typeof eventsQuerySchema>;
