import type { Tier } from '@/constants';
import { env } from '@/lib/env';
import { dodoClient } from '@/lib/dodo';
import { NotFoundError, ValidationError, ExternalServiceError } from '@/lib/errors';
import { billingRepository } from './billing.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { PLANS, getPlanAmount } from './plans';
import type { BillingCycle } from './billing.types';

export async function getSubscription(workspaceId: string) {
  const sub = await billingRepository.getSubscription(workspaceId);

  // L-22: Query actual member count instead of hardcoded/assumed values
  const actualMemberCount = await membershipRepository.countMembers(workspaceId);

  if (!sub) {
    // Free tier — no subscription record
    return {
      tier: 'free' as Tier,
      status: 'active' as const,
      billingCycle: null,
      currentPeriodStart: null,
      currentPeriodEnd: null,
      cancelAtPeriodEnd: false,
      seats: { included: 1, used: actualMemberCount, addOns: 0, addOnPricePerSeat: 0 },
      amount: 0,
      currency: 'USD',
      nextChargeAt: null,
      nextChargeAmount: 0,
      paymentMethod: null,
      trial: null,
    };
  }

  // GAP-44: Include trial info
  const trial = sub.status === 'trialing' && sub.trialExpiresAt
    ? {
        expiresAt: sub.trialExpiresAt,
        daysRemaining: Math.max(0, Math.ceil((new Date(sub.trialExpiresAt).getTime() - Date.now()) / (24 * 3600 * 1000))),
        extendedOnce: sub.trialExtendedOnce ?? false,
      }
    : null;

  return {
    tier: sub.tier,
    status: sub.status,
    billingCycle: sub.billingCycle,
    currentPeriodStart: sub.currentPeriodStart,
    currentPeriodEnd: sub.currentPeriodEnd,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    seats: {
      included: sub.seatsIncluded,
      used: actualMemberCount,
      addOns: sub.seatsAddOn,
      addOnPricePerSeat: sub.tier === 'team' ? PLANS.team.seatAddonMonthly : 0,
    },
    amount: sub.amount,
    currency: sub.currency,
    nextChargeAt: sub.cancelAtPeriodEnd ? null : sub.currentPeriodEnd,
    nextChargeAmount: sub.cancelAtPeriodEnd ? 0 : sub.amount,
    paymentMethod: null, // Payment method info comes from Dodo portal
    trial,
  };
}

export async function createCheckout(
  workspaceId: string,
  userId: string,
  tier: Exclude<Tier, 'free'>,
  billingCycle: BillingCycle,
  seatCount?: number,
) {
  const user = await userRepository.getById(userId);
  const email = user?.email ?? '';
  const name = user?.name ?? '';

  const plan = PLANS[tier];
  const productId = billingCycle === 'annual'
    ? plan.dodoProductId.annual
    : plan.dodoProductId.monthly;

  // Clamp seatCount to plan minimum — Team requires 2 minimum, Solo is 1
  const quantity = Math.max(seatCount ?? plan.minimumSeats, plan.minimumSeats);

  try {
    const session = await dodoClient.checkoutSessions.create({
      product_cart: [{ product_id: productId, quantity }],
      customer: { email, name },
      return_url: `${env.APP_URL}/settings/billing?success=true`,
      metadata: {
        workspaceId,
        userId,
        tier,
        billingCycle,
        seatCount: String(quantity),
      },
    });

    return {
      checkoutUrl: session.checkout_url ?? '',
      sessionId: session.session_id,
    };
  } catch (err) {
    throw new ExternalServiceError('dodo', err);
  }
}

export async function createPortalSession(workspaceId: string) {
  const sub = await billingRepository.getSubscription(workspaceId);
  if (!sub?.dodoCustomerId) {
    throw new NotFoundError('No active subscription');
  }

  try {
    // Use Dodo SDK to create a signed, time-limited portal session
    const portal = await dodoClient.customers.customerPortal.create(
      sub.dodoCustomerId,
      { return_url: `${env.APP_URL}/settings/billing` },
    );
    return { portalUrl: portal.link ?? '' };
  } catch (err) {
    throw new ExternalServiceError('dodo', err);
  }
}

export async function cancelSubscription(
  workspaceId: string,
  _reason: string,
  _feedback?: string,
) {
  const sub = await billingRepository.getSubscription(workspaceId);
  if (!sub?.dodoSubscriptionId) {
    throw new NotFoundError('No active subscription');
  }

  // H-32: Local-first update — write to DDB before calling Dodo API, rollback on failure
  await billingRepository.updateSubscription(workspaceId, {
    cancelAtPeriodEnd: true,
  });

  try {
    await dodoClient.subscriptions.update(sub.dodoSubscriptionId, {
      status: 'cancelled',
    });
  } catch (err) {
    // Rollback local change on Dodo API failure
    await billingRepository.updateSubscription(workspaceId, {
      cancelAtPeriodEnd: false,
    });
    throw new ExternalServiceError('dodo', err);
  }

  return {
    cancelAtPeriodEnd: true,
    periodEnd: sub.currentPeriodEnd,
  };
}

export async function reactivateSubscription(workspaceId: string) {
  const sub = await billingRepository.getSubscription(workspaceId);
  if (!sub?.dodoSubscriptionId) {
    throw new NotFoundError('No active subscription');
  }
  if (!sub.cancelAtPeriodEnd && sub.status === 'active') {
    throw new ValidationError('Subscription is not canceled');
  }

  // H-32: Local-first update — write to DDB before calling Dodo API, rollback on failure
  const previousStatus = sub.status;
  const previousCancelAtPeriodEnd = sub.cancelAtPeriodEnd;

  await billingRepository.updateSubscription(workspaceId, {
    cancelAtPeriodEnd: false,
    status: 'active',
  });

  try {
    await dodoClient.subscriptions.update(sub.dodoSubscriptionId, {
      status: 'active',
    });
  } catch (err) {
    // Rollback local change on Dodo API failure
    await billingRepository.updateSubscription(workspaceId, {
      cancelAtPeriodEnd: previousCancelAtPeriodEnd,
      status: previousStatus,
    });
    throw new ExternalServiceError('dodo', err);
  }

  return {
    tier: sub.tier,
    status: 'active' as const,
    cancelAtPeriodEnd: false,
  };
}

export async function changeBillingCycle(workspaceId: string, newCycle: BillingCycle) {
  const sub = await billingRepository.getSubscription(workspaceId);
  if (!sub?.dodoSubscriptionId || sub.tier === 'free') {
    throw new NotFoundError('No active subscription');
  }

  const plan = PLANS[sub.tier as Exclude<Tier, 'free'>];
  const productId = newCycle === 'annual'
    ? plan.dodoProductId.annual
    : plan.dodoProductId.monthly;

  // H-32: Local-first update — write to DDB before calling Dodo API, rollback on failure
  const previousBillingCycle = sub.billingCycle;
  const previousAmount = sub.amount;
  const newAmount = getPlanAmount(sub.tier as Exclude<Tier, 'free'>, newCycle);

  await billingRepository.updateSubscription(workspaceId, {
    billingCycle: newCycle,
    amount: newAmount,
  });

  try {
    await dodoClient.subscriptions.changePlan(sub.dodoSubscriptionId, {
      product_id: productId,
      quantity: 1,
      proration_billing_mode: 'prorated_immediately',
    });
  } catch (err) {
    // Rollback local change on Dodo API failure
    await billingRepository.updateSubscription(workspaceId, {
      billingCycle: previousBillingCycle,
      amount: previousAmount,
    });
    throw new ExternalServiceError('dodo', err);
  }

  // S20.05: Include prorationAmount in response
  const prorationAmount = newAmount - previousAmount;
  return {
    billingCycle: newCycle,
    nextChargeAt: sub.currentPeriodEnd,
    prorationAmount,
  };
}

export async function listInvoices(workspaceId: string, limit: number, cursor?: string) {
  return billingRepository.listInvoices(workspaceId, limit, cursor);
}
