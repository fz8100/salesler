import { z } from 'zod';

const schema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url(),
  NEXT_PUBLIC_WS_URL: z.string().url().optional(), // Wired in Sprint 10 (WebSocket)
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_FE_LOGS_ENABLED: z.enum(['true', 'false']).default('false'),
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().min(1),
  NEXT_PUBLIC_DODO_PUBLIC_KEY: z.string().min(1).optional(),
});

export const env = schema.parse({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
  NEXT_PUBLIC_WS_URL: process.env.NEXT_PUBLIC_WS_URL,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  NEXT_PUBLIC_FE_LOGS_ENABLED: process.env.NEXT_PUBLIC_FE_LOGS_ENABLED,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  NEXT_PUBLIC_DODO_PUBLIC_KEY: process.env.NEXT_PUBLIC_DODO_PUBLIC_KEY,
});
