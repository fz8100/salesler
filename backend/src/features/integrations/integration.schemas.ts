import { z } from 'zod';

export const gmailConnectSchema = z.object({
  email: z.string().email().max(320),
  appPassword: z.string().min(1).max(200),
});

export type GmailConnectInput = z.infer<typeof gmailConnectSchema>;
