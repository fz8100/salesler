import { z } from 'zod';

export const ingestSchema = z.object({
  source: z.enum(['twitter_dm', 'linkedin_dm']),
  conversationId: z.string().min(1).max(500),
  participant: z.object({
    handle: z.string().min(1).max(200),
    displayName: z.string().max(200).default(''),
    profileUrl: z.string().url().optional(),
    company: z.string().max(200).optional(),
    role: z.string().max(200).optional(),
  }),
  message: z.object({
    text: z.string().min(1).max(10000),
    timestamp: z.string(),
    attachmentUrls: z.array(z.string().url()).max(20).optional(),
    messageId: z.string().max(500).optional(),
    isFromSelf: z.boolean().default(false),
  }),
  isGroup: z.boolean().default(false),
});

export type IngestInput = z.infer<typeof ingestSchema>;

export const updateConversationSchema = z.object({
  isSynced: z.boolean(),
});

export type UpdateConversationInput = z.infer<typeof updateConversationSchema>;

export const heartbeatSchema = z.object({
  version: z.string().max(20),
  errors: z.array(z.object({
    source: z.string().max(50),
    error: z.string().max(500),
    timestamp: z.string().optional(),
  })).max(50).optional(),
});

export type HeartbeatInput = z.infer<typeof heartbeatSchema>;

export const listConversationsQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
});

export type ListConversationsQuery = z.infer<typeof listConversationsQuerySchema>;
