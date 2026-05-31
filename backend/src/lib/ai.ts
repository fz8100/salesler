import Anthropic from '@anthropic-ai/sdk';
import { env } from './env';

export const anthropic = new Anthropic({
  apiKey: env.ANTHROPIC_API_KEY,
  maxRetries: 2,
});

export const MODELS = {
  HAIKU: 'claude-haiku-4-5',
  SONNET: 'claude-sonnet-4-5',
} as const;

// Pricing in cents per million tokens
export const PRICING = {
  [MODELS.HAIKU]: { input: 100, output: 500, cacheWrite: 125, cacheRead: 10 },
  [MODELS.SONNET]: { input: 300, output: 1500, cacheWrite: 375, cacheRead: 30 },
} as const;
