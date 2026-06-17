import type { Tier } from '@/constants';
import { env } from '@/lib/env';
import { dodoClient } from '@/lib/dodo';
import { NotFoundError, ValidationError, ExternalServiceError } from '@/lib/errors';
import { billingRepository } from './billing.repository';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { PLANS, getPlanAmount } from './plans';
import type { BillingCycle, SubscriptionRecord } from './billing.types';

export const billingService = {
  async getSubscription(workspaceId: string) {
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
  },

  async createCheckout(
    workspaceId: string,
    userId: string,
    tier: Exclude<Tier, 'free'>,
    billingCycle: BillingCycle,
  ) {
    const user = await userRepository.getById(userId);
    const email = user?.email ?? '';
    const name = user?.name ?? '';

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
      // Use Dodo SDK to create a signed, time-limited portal session
      const portal = await dodoClient.customers.customerPortal.create(
        sub.dodoCustomerId,
        { return_url: `${env.APP_URL}/settings/billing` },
      );
      return { portalUrl: portal.link ?? '' };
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
  },

  async reactivateSubscription(workspaceId: string) {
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
  },

  async addSeat(workspaceId: string) {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub?.dodoSubscriptionId || sub.tier !== 'team') {
      throw new ValidationError('Seat management is only available for Team plans');
    }

    const currentSeats = sub.seatsIncluded + sub.seatsAddOn;
    const newSeats = currentSeats + 1;
    const seatPrice = PLANS.team.seatAddonMonthly;
    const newAmount = seatPrice * newSeats;

    // Local-first update
    await billingRepository.updateSubscription(workspaceId, {
      seatsAddOn: sub.seatsAddOn + 1,
      amount: sub.billingCycle === 'annual'
        ? PLANS.team.annual / 12 * newSeats // approximation for display
        : newAmount,
    });

    try {
      // Update Dodo subscription quantity
      if (PLANS.team.dodoProductId.seatAddon) {
        await dodoClient.subscriptions.changePlan(sub.dodoSubscriptionId, {
          product_id: sub.billingCycle === 'annual'
            ? PLANS.team.dodoProductId.annual
            : PLANS.team.dodoProductId.monthly,
          quantity: newSeats,
          proration_billing_mode: 'prorated_immediately',
        });
      }
    } catch (err) {
      // Rollback
      await billingRepository.updateSubscription(workspaceId, {
        seatsAddOn: sub.seatsAddOn,
        amount: sub.amount,
      });
      throw new ExternalServiceError('dodo', err);
    }

    return { totalSeats: newSeats, addOnSeats: sub.seatsAddOn + 1 };
  },

  async removeSeat(workspaceId: string) {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub?.dodoSubscriptionId || sub.tier !== 'team') {
      throw new ValidationError('Seat management is only available for Team plans');
    }

    const currentSeats = sub.seatsIncluded + sub.seatsAddOn;
    const minimumSeats = PLANS.team.minimumSeats;
    if (currentSeats <= minimumSeats) {
      throw new ValidationError(
        `Team plan requires a minimum of ${minimumSeats} seats. Cannot remove more seats.`,
      );
    }

    // Ensure we're not removing a seat that's in use
    const usedSeats = await membershipRepository.countMembers(workspaceId);
    if (usedSeats >= currentSeats) {
      throw new ValidationError(
        'All seats are in use. Remove a team member before removing a seat.',
      );
    }

    const newSeats = currentSeats - 1;
    const seatPrice = PLANS.team.seatAddonMonthly;
    const newAmount = seatPrice * newSeats;

    // Local-first update
    const previousAddOn = sub.seatsAddOn;
    const previousAmount = sub.amount;
    await billingRepository.updateSubscription(workspaceId, {
      seatsAddOn: Math.max(0, sub.seatsAddOn - 1),
      amount: sub.billingCycle === 'annual'
        ? PLANS.team.annual / 12 * newSeats
        : newAmount,
    });

    try {
      if (PLANS.team.dodoProductId.seatAddon) {
        await dodoClient.subscriptions.changePlan(sub.dodoSubscriptionId, {
          product_id: sub.billingCycle === 'annual'
            ? PLANS.team.dodoProductId.annual
            : PLANS.team.dodoProductId.monthly,
          quantity: newSeats,
          proration_billing_mode: 'prorated_immediately',
        });
      }
    } catch (err) {
      // Rollback
      await billingRepository.updateSubscription(workspaceId, {
        seatsAddOn: previousAddOn,
        amount: previousAmount,
      });
      throw new ExternalServiceError('dodo', err);
    }

    return { totalSeats: newSeats, addOnSeats: Math.max(0, sub.seatsAddOn - 1) };
  },

  async listInvoices(workspaceId: string, limit: number, cursor?: string) {
    return billingRepository.listInvoices(workspaceId, limit, cursor);
  },

  // GAP-46: Start 14-day Solo trial (no credit card required)
  async startTrial(workspaceId: string, _userId: string) {
    const existing = await billingRepository.getSubscription(workspaceId);

    // Cannot start trial if already on a paid plan or already trialing
    if (existing && existing.tier !== 'free') {
      throw new ValidationError('Cannot start a trial while on a paid plan');
    }
    if (existing?.status === 'trialing') {
      throw new ValidationError('A trial is already active for this workspace');
    }
    // Prevent re-trial if previously trialed (trialStartedAt was set)
    if (existing?.trialStartedAt) {
      throw new ValidationError('This workspace has already used its free trial');
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + 14 * 24 * 3600 * 1000);
    const nowIso = now.toISOString();
    const expiresIso = expiresAt.toISOString();

    const trialSub: SubscriptionRecord = {
      workspaceId,
      dodoSubscriptionId: '',
      dodoCustomerId: '',
      tier: 'solo',
      status: 'trialing',
      billingCycle: 'monthly',
      currentPeriodStart: nowIso,
      currentPeriodEnd: expiresIso,
      cancelAtPeriodEnd: false,
      seatsIncluded: 1,
      seatsAddOn: 0,
      amount: 0,
      currency: 'USD',
      trialStartedAt: nowIso,
      trialExpiresAt: expiresIso,
      trialExtendedOnce: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await billingRepository.putSubscription(trialSub);

    // Update workspace tier to solo
    await workspaceRepository.update(workspaceId, {
      tier: 'solo',
      updatedAt: nowIso,
    });

    return {
      tier: 'solo' as Tier,
      status: 'trialing' as const,
      trialExpiresAt: expiresIso,
      daysRemaining: 14,
    };
  },

  // GAP-48: Extend trial by 7 days (one-time, optional credit card via checkout)
  async extendTrial(workspaceId: string) {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub || sub.status !== 'trialing') {
      throw new ValidationError('No active trial to extend');
    }
    if (sub.trialExtendedOnce) {
      throw new ValidationError('Trial has already been extended once');
    }

    const currentExpiry = new Date(sub.trialExpiresAt ?? sub.currentPeriodEnd);
    const newExpiry = new Date(currentExpiry.getTime() + 7 * 24 * 3600 * 1000);
    const newExpiryIso = newExpiry.toISOString();

    await billingRepository.updateSubscription(workspaceId, {
      trialExpiresAt: newExpiryIso,
      currentPeriodEnd: newExpiryIso,
      trialExtendedOnce: true,
    });

    return {
      trialExpiresAt: newExpiryIso,
      daysRemaining: Math.max(0, Math.ceil((newExpiry.getTime() - Date.now()) / (24 * 3600 * 1000))),
    };
  },
};
