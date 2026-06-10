import { z } from 'zod';

export const listNotificationsQuerySchema = z.object({
  unread: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  limit: z
    .string()
    .optional()
    .transform((v) => (v ? Math.min(parseInt(v, 10), 100) : 20)),
  cursor: z.string().optional(),
});

export const markReadParamsSchema = z.object({
  id: z.string().min(1).max(100),
});

export const updatePreferencesSchema = z.object({
  preferences: z
    .record(
      z.string(),
      z.object({
        inApp: z.boolean().optional(),
        email: z.enum(['realtime', 'digest', 'weekly', 'off']).optional(),
      }),
    )
    .optional(),
  quietHours: z
    .object({
      enabled: z.boolean(),
      startHour: z.number().int().min(0).max(23),
      endHour: z.number().int().min(0).max(23),
      timezone: z.string().min(1).max(100),
    })
    .optional(),
  sound: z.boolean().optional(),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(500),
  }),
});

// S19.04: Email one-click unsubscribe
export const unsubscribeSchema = z.object({
  token: z.string().min(1).max(2048),
});
