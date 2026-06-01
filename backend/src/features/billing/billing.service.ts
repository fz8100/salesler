import type { Tier } from '@/constants';
import { env } from '@/lib/env';
import { dodoClient } from '@/lib/dodo';
import { NotFoundError, ValidationError, ExternalServiceError } from '@/lib/errors';
import { billingRepository } from './billing.repository';
import { PLANS, getPlanAmount } from './plans';
import type { BillingCycle } from './billing.types';

export const billingService = {
  async getSubscription(workspaceId: string) {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub) {
      // Free tier — no subscription record
      return {
        tier: 'free' as Tier,
        status: 'active' as const,
        billingCycle: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        cancelAtPeriodEnd: false,
        seats: { included: 1, used: 1, addOns: 0, addOnPricePerSeat: 0 },
        amount: 0,
        currency: 'USD',
        nextChargeAt: null,
        nextChargeAmount: 0,
        paymentMethod: null,
      };
    }

    return {
      tier: sub.tier,
      status: sub.status,
      billingCycle: sub.billingCycle,
      currentPeriodStart: sub.currentPeriodStart,
      currentPeriodEnd: sub.currentPeriodEnd,
      cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      seats: {
        included: sub.seatsIncluded,
        used: sub.seatsIncluded + sub.seatsAddOn,
        addOns: sub.seatsAddOn,
        addOnPricePerSeat: sub.tier === 'team' ? PLANS.team.seatAddonMonthly : 0,
      },
      amount: sub.amount,
      currency: sub.currency,
      nextChargeAt: sub.cancelAtPeriodEnd ? null : sub.currentPeriodEnd,
      nextChargeAmount: sub.cancelAtPeriodEnd ? 0 : sub.amount,
      paymentMethod: null, // Payment method info comes from Dodo portal
    };
  },

  async createCheckout(
    workspaceId: string,
    userId: string,
    tier: Exclude<Tier, 'free'>,
    billingCycle: BillingCycle,
    email: string,
    name: string,
  ) {
    const plan = PLANS[tier];
    const productId = billingCycle === 'annual'
      ? plan.dodoProductId.annual
      : plan.dodoProductId.monthly;

    try {
      const session = await dodoClient.checkoutSessions.create({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: { email, name },
        return_url: `${env.APP_URL}/settings/billing?success=true`,
        metadata: {
          workspaceId,
          userId,
          tier,
          billingCycle,
        },
      });

      return {
        checkoutUrl: session.checkout_url ?? '',
        sessionId: session.session_id,
      };
    } catch (err) {
      throw new ExternalServiceError('dodo', err);
    }
  },

  async createPortalSession(workspaceId: string) {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub?.dodoCustomerId) {
      throw new NotFoundError('No active subscription');
    }

    try {
      // Dodo customer portal URL — construct from customer ID
      const portalUrl = `https://checkout.dodopayments.com/customer-portal?customer_id=${sub.dodoCustomerId}`;
      return { portalUrl };
    } catch (err) {
      throw new ExternalServiceError('dodo', err);
    }
  },

  async cancelSubscription(
    workspaceId: string,
    _reason: string,
    _feedback?: string,
  ) {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub?.dodoSubscriptionId) {
      throw new NotFoundError('No active subscription');
    }

    try {
      await dodoClient.subscriptions.update(sub.dodoSubscriptionId, {
        status: 'cancelled',
      });
    } catch (err) {
      throw new ExternalServiceError('dodo', err);
    }

    await billingRepository.updateSubscription(workspaceId, {
      cancelAtPeriodEnd: true,
    });

    return {
      cancelAtPeriodEnd: true,
      periodEnd: sub.currentPeriodEnd,
    };
  },

  async reactivateSubscription(workspaceId: string) {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub?.dodoSubscriptionId) {
      throw new NotFoundError('No active subscription');
    }
    if (!sub.cancelAtPeriodEnd && sub.status === 'active') {
      throw new ValidationError('Subscription is not canceled');
    }

    try {
      await dodoClient.subscriptions.update(sub.dodoSubscriptionId, {
        status: 'active',
      });
    } catch (err) {
      throw new ExternalServiceError('dodo', err);
    }

    await billingRepository.updateSubscription(workspaceId, {
      cancelAtPeriodEnd: false,
      status: 'active',
    });

    return {
      tier: sub.tier,
      status: 'active' as const,
      cancelAtPeriodEnd: false,
    };
  },

  async changeBillingCycle(workspaceId: string, newCycle: BillingCycle) {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub?.dodoSubscriptionId || sub.tier === 'free') {
      throw new NotFoundError('No active subscription');
    }

    const plan = PLANS[sub.tier as Exclude<Tier, 'free'>];
    const productId = newCycle === 'annual'
      ? plan.dodoProductId.annual
      : plan.dodoProductId.monthly;

    try {
      await dodoClient.subscriptions.changePlan(sub.dodoSubscriptionId, {
        product_id: productId,
        quantity: 1,
        proration_billing_mode: 'prorated_immediately',
      });
    } catch (err) {
      throw new ExternalServiceError('dodo', err);
    }

    const newAmount = getPlanAmount(sub.tier as Exclude<Tier, 'free'>, newCycle);
    await billingRepository.updateSubscription(workspaceId, {
      billingCycle: newCycle,
      amount: newAmount,
    });

    return {
      billingCycle: newCycle,
      nextChargeAt: sub.currentPeriodEnd,
    };
  },

  async listInvoices(workspaceId: string, limit: number, cursor?: string) {
    return billingRepository.listInvoices(workspaceId, limit, cursor);
  },
};
