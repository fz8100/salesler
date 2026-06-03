import { dodoClient } from '@/lib/dodo';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { billingRepository } from './billing.repository';
import type { SubscriptionStatus } from './billing.types';

/**
 * Daily reconciliation job.
 * Compares local subscription state with Dodo's truth to catch missed webhooks.
 * Called from the scheduled Lambda handler.
 */
export async function reconcileDodoSubscriptions(): Promise<void> {
  let reconciled = 0;
  let checked = 0;
  let cursor: string | undefined;

  try {
    do {
      const page = await dodoClient.subscriptions.list({
        ...(cursor ? { page_token: cursor } : {}),
        page_size: 50,
      });

      const items = page?.items ?? [];
      for (const sub of items) {
        checked++;
        const record = sub as unknown as Record<string, unknown>;
        const subId = record.subscription_id as string | undefined;
        const status = record.status as string | undefined;
        const nextBilling = record.next_billing_date as string | undefined;

        if (!subId) continue;

        const local = await billingRepository.findByDodoSubscriptionId(subId);
        if (!local) continue;

        const dodoStatus = mapDodoStatus(status);
        const needsUpdate = local.status !== dodoStatus ||
          (nextBilling && local.currentPeriodEnd !== nextBilling);

        if (needsUpdate) {
          logger.warn('Dodo subscription drift detected', {
            dodoSubId: subId,
            workspaceId: local.workspaceId,
            localStatus: local.status,
            dodoStatus,
          });

          await billingRepository.updateSubscription(local.workspaceId, {
            status: dodoStatus,
            ...(nextBilling ? { currentPeriodEnd: nextBilling } : {}),
          });
          reconciled++;
        }
      }

      cursor = (page as unknown as Record<string, unknown>).next_page_token as string | undefined;
    } while (cursor);
  } catch (err) {
    logger.error('Dodo reconciliation failed', { error: (err as Error).message });
    // H-42: Re-throw in non-production so devs notice failures immediately
    if (env.STAGE !== 'prod') throw err;
  }

  if (reconciled > 0) {
    logger.info('Dodo reconciliation complete', { checked, reconciled });
  }
}

function mapDodoStatus(status?: string): SubscriptionStatus {
  switch (status) {
    case 'active': return 'active';
    case 'cancelled': return 'canceled';
    case 'failed':
    case 'expired': return 'past_due';
    case 'on_hold':
    case 'paused': return 'paused';
    default: return 'active';
  }
}
