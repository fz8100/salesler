import { z } from 'zod';

export const BRAND_VOICE_TONES = ['professional', 'friendly', 'casual', 'formal', 'custom'] as const;

export const updateBrandVoiceSchema = z.object({
  tone: z.enum(BRAND_VOICE_TONES).optional(),
  description: z.string().max(500).optional(),
  samples: z.tuple([
    z.string().max(2000),
    z.string().max(2000),
    z.string().max(2000),
  ]).optional(),
  industry: z.string().max(100).optional(),
  customerType: z.string().max(200).optional(),
});

export const brandVoicePreviewSchema = z.object({
  context: z.enum(['email', 'proposal', 'reminder']),
});

export type UpdateBrandVoiceInput = z.infer<typeof updateBrandVoiceSchema>;
export type BrandVoicePreviewInput = z.infer<typeof brandVoicePreviewSchema>;
