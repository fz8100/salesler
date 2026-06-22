import type { Tier } from '@/constants';
import { PRICING } from '@/constants';
import { logger } from '@/lib/logger';
import { dodoClient } from '@/lib/dodo';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { NotFoundError, ValidationError, ExternalServiceError, TierLimitError } from '@/lib/errors';
import { billingRepository } from './billing.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { PLANS, getPlanAmount } from './plans';
import { TIER_ORDER, type SubscriptionStatus } from './billing.types';

/**
 * G9: In-app tier downgrade.
 * - Downgrade to free: cancels Dodo subscription (free has no Dodo product).
 * - Downgrade to solo: changes Dodo plan via changePlan API.
 * Blocks downgrade if member count exceeds the target tier's seat limit.
 */
export async function downgradeSubscription(
  workspaceId: string,
  targetTier: Exclude<Tier, 'team'>,
) {
  const sub = await billingRepository.getSubscription(workspaceId);
  if (!sub?.dodoSubscriptionId) {
    throw new NotFoundError('No active subscription');
  }
  if (sub.tier === 'free') {
    throw new ValidationError('Cannot downgrade a free plan');
  }

  if (TIER_ORDER[targetTier] >= TIER_ORDER[sub.tier]) {
    throw new ValidationError(`Cannot downgrade from ${sub.tier} to ${targetTier} — target must be a lower tier`);
  }

  const memberCount = await membershipRepository.countMembers(workspaceId);
  const newLimit = PRICING[targetTier].user_limit ?? 1;
  if (memberCount > newLimit) {
    throw new TierLimitError(
      `Cannot downgrade: you have ${memberCount} member(s) but the ${targetTier} plan only supports ${newLimit}. Remove ${memberCount - newLimit} member(s) first.`,
      { memberCount, newLimit, excess: memberCount - newLimit },
    );
  }

  if (targetTier === 'free') {
    return downgradeToFree(workspaceId, sub);
  }
  return downgradeToSolo(workspaceId, sub);
}

async function downgradeToFree(
  workspaceId: string,
  sub: { tier: Tier; status: string; dodoSubscriptionId: string },
) {
  const previousTier = sub.tier;
  await billingRepository.updateSubscription(workspaceId, {
    tier: 'free' as Tier,
    status: 'canceled',
    cancelAtPeriodEnd: false,
  });

  try {
    await dodoClient.subscriptions.update(sub.dodoSubscriptionId, { status: 'cancelled' });
  } catch (err) {
    await billingRepository.updateSubscription(workspaceId, { tier: previousTier, status: sub.status as SubscriptionStatus });
    throw new ExternalServiceError('dodo', err);
  }

  workspaceRepository
    .update(workspaceId, { tier: 'free' as Tier, updatedAt: new Date().toISOString() })
    .catch((err: unknown) => { logger.warn('Failed to sync workspace tier on downgrade', { workspaceId, error: err }); });
  publishRealtimeEvent([`workspace:${workspaceId}`], {
    type: REALTIME_EVENTS.BILLING_TIER_CHANGED,
    tier: 'free',
  }).catch((err: unknown) => { logger.warn('Failed to broadcast tier change', { workspaceId, error: err }); });

  return { previousTier, tier: 'free' as const, nextChargeAt: null };
}

async function downgradeToSolo(
  workspaceId: string,
  sub: { tier: Tier; amount: number; billingCycle: 'monthly' | 'annual'; dodoSubscriptionId: string; currentPeriodEnd: string },
) {
  const plan = PLANS.solo;
  const productId = sub.billingCycle === 'annual' ? plan.dodoProductId.annual : plan.dodoProductId.monthly;
  const newAmount = getPlanAmount('solo', sub.billingCycle);

  await billingRepository.updateSubscription(workspaceId, { tier: 'solo' as Tier, amount: newAmount });

  try {
    await dodoClient.subscriptions.changePlan(sub.dodoSubscriptionId, {
      product_id: productId,
      quantity: 1,
      proration_billing_mode: 'prorated_immediately',
    });
  } catch (err) {
    await billingRepository.updateSubscription(workspaceId, { tier: sub.tier, amount: sub.amount });
    throw new ExternalServiceError('dodo', err);
  }

  workspaceRepository
    .update(workspaceId, { tier: 'solo' as Tier, updatedAt: new Date().toISOString() })
    .catch((err: unknown) => { logger.warn('Failed to sync workspace tier on downgrade', { workspaceId, error: err }); });
  publishRealtimeEvent([`workspace:${workspaceId}`], {
    type: REALTIME_EVENTS.BILLING_TIER_CHANGED,
    tier: 'solo',
  }).catch((err: unknown) => { logger.warn('Failed to broadcast tier change', { workspaceId, error: err }); });

  return { previousTier: sub.tier, tier: 'solo' as const, nextChargeAt: sub.currentPeriodEnd };
}
