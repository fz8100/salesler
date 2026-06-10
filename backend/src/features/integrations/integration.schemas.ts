import { z } from 'zod';

export const gmailConnectSchema = z.object({
  email: z.string().email().max(320),
  appPassword: z.string().min(1).max(200),
});

export type GmailConnectInput = z.infer<typeof gmailConnectSchema>;

export const gmailConfigUpdateSchema = z.object({
  syncFrequencySeconds: z.number().int().min(300).max(86400).optional(),
  initialSyncDays: z.number().int().min(1).max(90).optional(),
});

export type GmailConfigUpdateInput = z.infer<typeof gmailConfigUpdateSchema>;
