import { z } from 'zod';

export const startRecordingSchema = z.object({
  dealId: z.string().optional(),
});

export const finalizeRecordingSchema = z.object({
  audioS3Key: z.string().min(1),
  durationSeconds: z.number().min(1).max(3600),
  dealId: z.string().optional(),
});

export const updateMemoSchema = z.object({
  transcript: z.string().max(100000).optional(),
  dealId: z.string().nullable().optional(),
});

export const listMemosSchema = z.object({
  dealId: z.string().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().min(1).max(50).default(20),
});

export type StartRecordingInput = z.infer<typeof startRecordingSchema>;
export type FinalizeRecordingInput = z.infer<typeof finalizeRecordingSchema>;
export type UpdateMemoInput = z.infer<typeof updateMemoSchema>;
export type ListMemosInput = z.infer<typeof listMemosSchema>;
