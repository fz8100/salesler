import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { env } from '@/lib/env';
import { dodoClient } from '@/lib/dodo';
import { AuthenticationError } from '@/lib/errors';
import { billingRepository } from './billing.repository';

export interface DodoWebhookData {
  subscription_id?: string;
  payment_id?: string;
  customer: { customer_id: string; email: string; name: string };
  product_id: string;
  status: string;
  recurring_pre_tax_amount?: number;
  total_amount?: number;
  payment_frequency_interval?: string;
  currency: string;
  created_at: string;
  next_billing_date?: string;
  cancelled_at?: string | null;
  metadata?: Record<string, string>;
}

export interface DodoWebhookPayload {
  business_id: string;
  type: string;
  timestamp: string;
  data: DodoWebhookData;
}

export const dodoEventService = {
  /**
   * Verify webhook signature and parse payload.
   * Throws AuthenticationError if signature is invalid.
   */
  verifyAndParse(rawBody: string, headers: Record<string, string>): { eventId: string; payload: DodoWebhookPayload } {
    // SDK throws if signature invalid
    dodoClient.webhooks.unwrap(rawBody, { headers });
    const payload = JSON.parse(rawBody) as DodoWebhookPayload;
    // Use webhook-id header if available; otherwise generate a unique ID
    const eventId = headers['webhook-id'] || ulid();
    return { eventId, payload };
  },

  /**
   * Process a verified Dodo webhook event with idempotency.
   */
  async process(eventId: string, payload: DodoWebhookPayload): Promise<void> {
    // Validate that the webhook is for our business
    if (env.DODO_BUSINESS_ID && payload.business_id !== env.DODO_BUSINESS_ID) {
      logger.warn('Dodo webhook business_id mismatch', {
        expected: env.DODO_BUSINESS_ID,
        received: payload.business_id,
      });
      throw new AuthenticationError('Invalid business_id');
    }

    // Idempotency: attempt to claim the event
    const claimed = await billingRepository.claimWebhookEvent(eventId, payload.type);
    if (!claimed) {
      logger.info('Dodo webhook already processed', { eventId });
      return;
    }

    try {
      await this.route(payload);
      await billingRepository.markWebhookProcessed(eventId);
    } catch (err) {
      logger.error('Dodo webhook processing failed', { eventId, type: payload.type, error: (err as Error).message });
      throw err;
    }
  },

  route: undefined as any,
};
