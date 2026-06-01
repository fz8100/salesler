import { z } from 'zod';

export const createApiKeySchema = z.object({
  name: z.string().min(1).max(100).trim(),
});

export type CreateApiKeyInput = z.infer<typeof createApiKeySchema>;

export const listApiKeysSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type ListApiKeysInput = z.infer<typeof listApiKeysSchema>;
