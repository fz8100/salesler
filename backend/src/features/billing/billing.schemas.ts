import { z } from 'zod';

// S20.04: Added seatCount for team tier checkout
export const checkoutSchema = z.object({
  tier: z.enum(['solo', 'pro', 'team']),
  billingCycle: z.enum(['monthly', 'annual']),
  seatCount: z.number().int().min(1).max(100).optional(),
});

export const cancelSchema = z.object({
  reason: z.enum(['too_expensive', 'missing_feature', 'switching', 'not_using', 'other']),
  feedback: z.string().max(1000).optional(),
});

export const changeCycleSchema = z.object({
  billingCycle: z.enum(['monthly', 'annual']),
});

export const invoiceListSchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
