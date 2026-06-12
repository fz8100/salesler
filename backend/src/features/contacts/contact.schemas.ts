import { z } from 'zod';

export const createContactSchema = z.object({
  firstName: z.string().min(1).max(100).trim(),
  lastName: z.string().max(100).trim().default(''),
  email: z.string().email().toLowerCase().trim().optional().or(z.literal('')),
  title: z.string().max(200).optional(),
  phone: z.string().max(50).optional(),
  companyId: z.string().optional(),
  companyName: z.string().max(200).optional(),
  tags: z.array(z.string().max(50)).max(20).default([]),
  notes: z.string().max(10000).optional(),
  source: z.enum(['manual', 'chrome_extension']).optional(),
});

export type CreateContactInput = z.infer<typeof createContactSchema>;

export const updateContactSchema = z.object({
  firstName: z.string().min(1).max(100).trim().optional(),
  lastName: z.string().max(100).trim().optional(),
  email: z.string().email().toLowerCase().trim().optional(),
  title: z.string().max(200).optional(),
  phone: z.string().max(50).optional(),
  companyId: z.string().optional(),
  companyName: z.string().max(200).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  notes: z.string().max(10000).optional(),
});

export type UpdateContactInput = z.infer<typeof updateContactSchema>;

export const createCompanySchema = z.object({
  name: z.string().min(1).max(200).trim(),
  domain: z.string().max(200).toLowerCase().trim().optional(),
  website: z.string().url().optional(),
  industry: z.string().max(100).optional(),
  tags: z.array(z.string().max(50)).max(20).default([]),
  notes: z.string().max(10000).optional(),
});

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;

export const updateCompanySchema = z.object({
  name: z.string().min(1).max(200).trim().optional(),
  domain: z.string().max(200).toLowerCase().trim().optional(),
  website: z.string().url().optional(),
  industry: z.string().max(100).optional(),
  tags: z.array(z.string().max(50)).max(20).optional(),
  notes: z.string().max(10000).optional(),
});

export type UpdateCompanyInput = z.infer<typeof updateCompanySchema>;

export const listQuerySchema = z.object({
  q: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
});

export type ListQueryInput = z.infer<typeof listQuerySchema>;
