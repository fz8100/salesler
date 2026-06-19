import { logger } from '@/lib/logger';
import { env } from '@/lib/env';
import { publishEvent, publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { sesService } from '@/lib/ses';
import { billingRepository } from './billing.repository';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { subscriptionRepository } from '@/features/workspaces/subscription.repository';
import { PLANS, getTierByProductId } from './plans';
import type { Tier } from '@/constants';
import type { SubscriptionRecord, BillingCycle } from './billing.types';
import type { DodoWebhookData, DodoWebhookPayload } from './dodoEvent.validation';

export const dodoEventService = {
  async route(payload: DodoWebhookPayload): Promise<void> {
    switch (payload.type) {
      case 'subscription.active':
        await this.handleSubscriptionActive(payload.data);
        break;
      case 'subscription.renewed':
        await this.handleSubscriptionRenewed(payload.data);
        break;
      case 'subscription.cancelled':
        await this.handleSubscriptionCancelled(payload.data);
        break;
      case 'subscription.failed':
      case 'subscription.expired':
        await this.handleSubscriptionFailed(payload.data);
        break;
      case 'subscription.on_hold':
        await this.handleSubscriptionPaused(payload.data);
        break;
      case 'payment.succeeded':
        await this.handlePaymentSucceeded(payload.data);
        break;
      case 'payment.failed':
        await this.handlePaymentFailed(payload.data);
        break;
      // S20.03: Handle customer payment method updates from Dodo portal
      case 'subscription.updated':
        await this.handleSubscriptionUpdated(payload.data);
        break;
      case 'customer.updated':
        await this.handleCustomerUpdated(payload.data);
        break;
      default:
        logger.warn('Unhandled Dodo event type', { type: payload.type });
    }
  },

  async handleSubscriptionActive(data: DodoWebhookData): Promise<void> {
    const workspaceId = data.metadata?.['workspaceId'];
    const tier = getTierByProductId(data.product_id) ?? (data.metadata?.['tier'] as 'solo' | 'team' | undefined);
    if (!workspaceId || !tier) {
      logger.warn('Missing metadata in subscription.active', { customerId: data.customer.customer_id });
      return;
    }

    const plan = PLANS[tier];
    const cycle = mapFrequencyToCycle(data.payment_frequency_interval);
    const now = new Date().toISOString();

    const sub: SubscriptionRecord = {
      workspaceId,
      dodoSubscriptionId: data.subscription_id ?? '',
      dodoCustomerId: data.customer.customer_id,
      tier,
      status: 'active',
      billingCycle: cycle,
      currentPeriodStart: data.created_at,
      currentPeriodEnd: data.next_billing_date ?? now,
      cancelAtPeriodEnd: false,
      seatsIncluded: plan.seatsIncluded,
      seatsAddOn: 0,
      amount: data.recurring_pre_tax_amount ?? 0,
      currency: data.currency,
      createdAt: now,
      updatedAt: now,
    };

    await billingRepository.putSubscription(sub);
    await notifyTierChange(workspaceId, tier);

    // Trigger retroactive reclassification of existing unclassified emails
    await publishEvent('email.reclassify_all', {
      workspaceId,
      triggeredBy: 'tier_upgrade',
      previousTier: 'free',
    }).catch((err: unknown) => { logger.warn('Failed to publish reclassify event', { err }); });
  },

  async handleSubscriptionRenewed(data: DodoWebhookData): Promise<void> {
    const sub = await resolveSubscription(data);
    if (!sub) return;

    await billingRepository.updateSubscription(sub.workspaceId, {
      status: 'active',
      currentPeriodStart: data.created_at,
      currentPeriodEnd: data.next_billing_date ?? sub.currentPeriodEnd,
      cancelAtPeriodEnd: false,
      paymentFailureCount: 0,
    });

    await notifyTierChange(sub.workspaceId, sub.tier);

    // Trigger retroactive reclassification of existing unclassified emails
    await publishEvent('email.reclassify_all', {
      workspaceId: sub.workspaceId,
      triggeredBy: 'tier_upgrade',
      previousTier: sub.tier,
    }).catch((err: unknown) => { logger.warn('Failed to publish reclassify event', { err }); });
  },

  async handleSubscriptionUpdated(data: DodoWebhookData): Promise<void> {
    const sub = await resolveSubscription(data);
    if (!sub) return;

    const tier = getTierByProductId(data.product_id) ?? (data.metadata?.['tier'] as 'solo' | 'team' | undefined);
    const cycle = mapFrequencyToCycle(data.payment_frequency_interval);

    const updates: Record<string, unknown> = {
      status: 'active',
      currentPeriodStart: data.created_at,
      currentPeriodEnd: data.next_billing_date ?? sub.currentPeriodEnd,
      billingCycle: cycle,
      cancelAtPeriodEnd: false,
      amount: data.recurring_pre_tax_amount ?? sub.amount,
      currency: data.currency || sub.currency,
    };

    if (tier) {
      updates.tier = tier;
    }

    await billingRepository.updateSubscription(sub.workspaceId, updates);

    await notifyTierChange(sub.workspaceId, tier ?? sub.tier);
  },

  async handleSubscriptionCancelled(data: DodoWebhookData): Promise<void> {
    const sub = await resolveSubscription(data);
    if (!sub) return;

    // Keep the current tier active until the period ends — don't downgrade immediately.
    // A scheduled job should handle the actual downgrade to free at period end.
    await billingRepository.updateSubscription(sub.workspaceId, {
      cancelAtPeriodEnd: true,
    });

    await notifyTierChange(sub.workspaceId, sub.tier);
  },

  async handleSubscriptionFailed(data: DodoWebhookData): Promise<void> {
    const sub = await resolveSubscription(data);
    if (!sub) return;

    await billingRepository.updateSubscription(sub.workspaceId, {
      status: 'past_due',
    });

    await notifyTierChange(sub.workspaceId, sub.tier);
  },

  async handleSubscriptionPaused(data: DodoWebhookData): Promise<void> {
    const sub = await resolveSubscription(data);
    if (!sub) return;

    await billingRepository.updateSubscription(sub.workspaceId, {
      status: 'paused',
    });
  },

  async handlePaymentSucceeded(data: DodoWebhookData): Promise<void> {
    const sub = await resolveSubscription(data);
    if (!sub) return;

    // Reset payment failure tracking on successful payment
    if (sub.paymentFailureCount && sub.paymentFailureCount > 0) {
      await billingRepository.updateSubscription(sub.workspaceId, {
        status: 'active',
        paymentFailureCount: 0,
      });
    }

    await billingRepository.putInvoice({
      workspaceId: sub.workspaceId,
      invoiceId: data.payment_id ?? `inv_${Date.now()}`,
      dodoInvoiceId: data.payment_id ?? '',
      amount: data.total_amount ?? data.recurring_pre_tax_amount ?? 0,
      currency: data.currency,
      status: 'paid',
      date: data.created_at,
      periodStart: sub.currentPeriodStart,
      periodEnd: sub.currentPeriodEnd,
    });
  },

  // GAP-55: Billing failure escalation — 1st: notify, 2nd: escalate, 3rd: pause+downgrade
  async handlePaymentFailed(data: DodoWebhookData): Promise<void> {
    const sub = await resolveSubscription(data);
    if (!sub) return;

    const failureCount = (sub.paymentFailureCount ?? 0) + 1;
    const now = new Date().toISOString();

    if (failureCount >= 3) {
      // 3rd failure: pause subscription and downgrade to free
      await billingRepository.updateSubscription(sub.workspaceId, {
        status: 'paused',
        paymentFailureCount: failureCount,
        lastPaymentFailureAt: now,
      });
      await subscriptionRepository.updateTier(sub.workspaceId, 'free');
      await workspaceRepository.update(sub.workspaceId, {
        tier: 'free' as Tier,
        updatedAt: now,
      });
      logger.info('Subscription paused and downgraded after 3 payment failures', {
        workspaceId: sub.workspaceId,
        failureCount,
      });
    } else {
      await billingRepository.updateSubscription(sub.workspaceId, {
        status: 'past_due',
        paymentFailureCount: failureCount,
        lastPaymentFailureAt: now,
      });
    }

    // Send escalation email to workspace owner
    await sendPaymentFailureEmail(sub.workspaceId, failureCount).catch((err: unknown) => { logger.warn('Failed to send payment failure email', { workspaceId: sub.workspaceId, error: err }); });

    await publishRealtimeEvent([`workspace:${sub.workspaceId}`], {
      type: REALTIME_EVENTS.BILLING_PAYMENT_FAILED,
    });
  },

  // S20.03: Sync customer info changes from Dodo portal
  async handleCustomerUpdated(data: DodoWebhookData): Promise<void> {
    const sub = await resolveSubscription(data);
    if (!sub) return;

    // Re-activate if payment method was updated and subscription was past_due
    if (sub.status === 'past_due') {
      await billingRepository.updateSubscription(sub.workspaceId, {
        status: 'active',
        paymentFailureCount: 0,
      });
      logger.info('Subscription re-activated after customer update', {
        workspaceId: sub.workspaceId,
        customerId: data.customer.customer_id,
      });
    }
  },
};

async function resolveSubscription(data: DodoWebhookData): Promise<SubscriptionRecord | null> {
  if (data.subscription_id) {
    const sub = await billingRepository.findByDodoSubscriptionId(data.subscription_id);
    if (sub) return sub;
  }
  const sub = await billingRepository.findByDodoCustomerId(data.customer.customer_id);
  if (!sub) {
    logger.warn('Could not resolve workspace for Dodo event', { customerId: data.customer.customer_id });
  }
  return sub;
}

function mapFrequencyToCycle(interval?: string): BillingCycle {
  if (interval === 'Year' || interval === 'year') return 'annual';
  return 'monthly';
}

/** GAP-55: Send payment failure escalation email to workspace owner */
async function sendPaymentFailureEmail(workspaceId: string, attempt: number): Promise<void> {
  const workspace = await workspaceRepository.getById(workspaceId);
  if (!workspace?.ownerId) return;

  const owner = await userRepository.getById(workspace.ownerId);
  if (!owner?.email) return;

  const html = sesService.templates.paymentFailed({
    name: owner.name.split(' ')[0] ?? owner.name,
    attempt,
    portalUrl: `${env.APP_URL}/settings/billing`,
  });

  await sesService.sendEmail({
    to: owner.email,
    subject: attempt >= 3
      ? 'Your Salesler account has been downgraded'
      : 'Action required: Payment failed for your Salesler subscription',
    html,
  });
}

async function notifyTierChange(workspaceId: string, tier: string): Promise<void> {
  // Keep workspace profile tier in sync with the subscription record
  workspaceRepository
    .update(workspaceId, { tier: tier as 'free' | 'solo' | 'team', updatedAt: new Date().toISOString() })
    .catch((err: unknown) => { logger.warn('Failed to sync workspace profile tier', { workspaceId, error: (err as Error).message }); });

  publishRealtimeEvent([`workspace:${workspaceId}`], {
    type: REALTIME_EVENTS.BILLING_TIER_CHANGED,
    tier,
  }).catch((err: unknown) => { logger.warn('Failed to broadcast tier change', { workspaceId, error: (err as Error).message }); });
}
