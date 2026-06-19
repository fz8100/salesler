import { z } from 'zod';

const ClassificationSchema = z.object({
  isSales: z.boolean(),
  confidence: z.number().min(0).max(1),
  category: z.enum(['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales', 'promotional']),
  reasoning: z.string(),
});

export type ClassificationResult = z.infer<typeof ClassificationSchema>;

const BatchClassificationSchema = z.object({
  results: z.array(
    z.object({
      emailIndex: z.number(),
      isSales: z.boolean(),
      confidence: z.number().min(0).max(1),
      category: z.enum(['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales', 'promotional']),
      reasoning: z.string(),
    }),
  ),
});

export interface ClassifyEmailInput {
  workspaceId: string;
  emailMessageId: string;
  from: string;
  fromName?: string;
  to: string[];
  subject: string;
  bodyText?: string;
  integrationEmail: string; // user's own email — used to determine their domain
  isLikelyNewsletter?: boolean;
}

export { ClassificationSchema, BatchClassificationSchema };
