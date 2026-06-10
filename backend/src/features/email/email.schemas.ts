import { z } from 'zod';

export const sendEmailSchema = z.object({
  to: z.string().email().max(320),
  subject: z.string().min(1).max(1000),
  html: z.string().min(1).max(100000),
  fromEmail: z.string().email().max(320),
  inReplyTo: z.string().max(500).optional(),
  dealId: z.string().max(100).optional(),
});

export type SendEmailInput = z.infer<typeof sendEmailSchema>;

export const listEmailsQuerySchema = z.object({
  cursor: z.string().optional(),
  q: z.string().max(200).optional(),
  limit: z
    .string()
    .optional()
    .transform((v) => (v ? parseInt(v, 10) : 50))
    .pipe(z.number().int().min(1).max(200)),
  unread: z
    .string()
    .optional()
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined)),
  linked: z
    .string()
    .optional()
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined)),
  isSalesEmail: z
    .string()
    .optional()
    .transform((v) => (v === 'true' ? true : v === 'false' ? false : undefined)),
  sortBy: z.enum(['date', 'from', 'subject']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional(),
});

export type ListEmailsQuery = z.infer<typeof listEmailsQuerySchema>;

export const updateEmailSchema = z.object({
  isRead: z.boolean().optional(),
  dealId: z.string().max(100).nullable().optional(),
});

export type UpdateEmailInput = z.infer<typeof updateEmailSchema>;

export const snoozeEmailSchema = z.object({
  until: z.string().datetime(),
});

export type SnoozeEmailInput = z.infer<typeof snoozeEmailSchema>;

export const createDealFromEmailSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  stage: z.string().min(1).optional(),
});

export type CreateDealFromEmailInput = z.infer<typeof createDealFromEmailSchema>;
