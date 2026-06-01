import { z } from 'zod';

const VALID_TYPES = ['deal', 'contact', 'email', 'proposal', 'company'] as const;

export const searchQuerySchema = z.object({
  q: z.string().min(1).max(200).trim(),
  types: z
    .string()
    .optional()
    .transform((val) => {
      if (!val) return [...VALID_TYPES];
      return val
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter((t): t is (typeof VALID_TYPES)[number] =>
          (VALID_TYPES as readonly string[]).includes(t),
        );
    }),
  limit: z.coerce.number().min(1).max(20).default(5),
});

export type SearchQueryInput = z.infer<typeof searchQuerySchema>;
