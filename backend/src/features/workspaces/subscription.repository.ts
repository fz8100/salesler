// S20.08: Consolidated — delegates to billing.repository (single source of truth)
// Legacy callers import from here; all DDB access goes through billing.repository.

import { billingRepository } from '@/features/billing/billing.repository';
import type { Tier } from '@/constants';

// Legacy SubscriptionRecord shape (subset of billing SubscriptionRecord)
export interface LegacySubscriptionRecord {
  workspaceId: string;
  tier: Tier;
  status: 'active' | 'cancelled' | 'past_due';
  createdAt: string;
  updatedAt?: string;
}

export const subscriptionRepository = {
  async create(subscription: LegacySubscriptionRecord): Promise<void> {
    // Write a minimal subscription record for new free workspaces
    await billingRepository.putSubscription({
      workspaceId: subscription.workspaceId,
      dodoSubscriptionId: '',
      dodoCustomerId: '',
      tier: subscription.tier,
      status: subscription.status === 'cancelled' ? 'cancelled' : 'active',
      billingCycle: 'monthly',
      currentPeriodStart: subscription.createdAt,
      currentPeriodEnd: '',
      cancelAtPeriodEnd: false,
      seatsIncluded: 1,
      seatsAddOn: 0,
      amount: 0,
      currency: 'USD',
      createdAt: subscription.createdAt,
      updatedAt: subscription.updatedAt ?? subscription.createdAt,
    });
  },

  async get(workspaceId: string): Promise<LegacySubscriptionRecord | null> {
    const sub = await billingRepository.getSubscription(workspaceId);
    if (!sub) return null;
    return {
      workspaceId: sub.workspaceId,
      tier: sub.tier,
      status: sub.status === 'cancelled' || sub.status === 'expired'
        ? 'cancelled'
        : sub.status === 'past_due'
          ? 'past_due'
          : 'active',
      createdAt: sub.createdAt,
      updatedAt: sub.updatedAt,
    };
  },

  async updateTier(workspaceId: string, tier: Tier): Promise<void> {
    await billingRepository.updateSubscription(workspaceId, { tier });
  },
};
