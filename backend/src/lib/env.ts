import { z } from 'zod';

const schema = z.object({
  STAGE: z.enum(['dev', 'staging', 'prod']),
  AWS_REGION: z.string().default('us-east-1'),
  MAIN_TABLE: z.string().min(1),
  EVENT_BUS_NAME: z.string().min(1),

  // Set by WS stack after Sprint 1 — optional until websocket Lambda is deployed
  WS_API_ENDPOINT: z.string().url().optional(),

  S3_BUCKET: z.string().min(1),

  JWT_PRIVATE_KEY: z.string().min(1),
  JWT_PUBLIC_KEY: z.string().min(1),

  MASTER_ENCRYPTION_KEY: z.string().length(44), // base64(32 bytes) = 44 chars

  ANTHROPIC_API_KEY: z.string().startsWith('sk-ant-'),
  DEEPSEEK_API_KEY: z.string().min(1),
  DODO_API_KEY: z.string().min(1),
  DODO_WEBHOOK_SECRET: z.string().min(1),
  DODO_BUSINESS_ID: z.string().min(1).optional(),
  DEEPGRAM_API_KEY: z.string().min(1),
  SLACK_SIGNING_SECRET: z.string().min(1).optional(),
  SLACK_CLIENT_ID: z.string().transform((v) => v || undefined).optional(),
  SLACK_CLIENT_SECRET: z.string().transform((v) => v || undefined).optional(),
  GOOGLE_OAUTH_CLIENT_ID: z.string().transform((v) => v || undefined).optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().transform((v) => v || undefined).optional(),

  VAPID_PUBLIC_KEY: z.string().min(1),
  VAPID_PRIVATE_KEY: z.string().min(1),
  VAPID_SUBJECT: z.string().email().or(z.string().url()),

  SUPERADMIN_USER_IDS: z
    .string()
    .transform(s => s.split(',').filter(Boolean))
    .pipe(z.array(z.string())),

  GIT_SHA: z.string().optional().default('unknown'),

  APP_URL: z.string().url(),
  API_URL: z.string().url(),
  ADMIN_URL: z.string().url().optional(),

  FROM_EMAIL: z.string().email().optional(),
  NOTIFICATION_FROM_EMAIL: z.string().email().optional(),

  PORT: z.coerce.number().default(3001),
});

export const env = schema.parse(process.env);
export type Env = z.infer<typeof schema>;
