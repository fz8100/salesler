import type { Tier } from '@/constants';
import { ValidationError, ExternalServiceError } from '@/lib/errors';
import { billingRepository } from './billing.repository';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { dodoClient } from '@/lib/dodo';
import { PLANS } from './plans';
import type { SubscriptionRecord } from './billing.types';

// GAP-46: Start 14-day Solo trial (no credit card required)
export async function startTrial(workspaceId: string, _userId: string) {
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
}

// GAP-48: Extend trial by 7 days (one-time, optional credit card via checkout)
export async function extendTrial(workspaceId: string) {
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
}

export async function addSeat(workspaceId: string) {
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
}

export async function removeSeat(workspaceId: string) {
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
}
