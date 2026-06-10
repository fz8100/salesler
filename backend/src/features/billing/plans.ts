import type { Tier } from '@/constants';
import type { BillingCycle } from './billing.types';

export interface PlanConfig {
  tier: Exclude<Tier, 'free'>;
  name: string;
  seatsIncluded: number;
  monthly: number; // cents
  annual: number; // cents (total per year)
  seatAddonMonthly: number; // cents per extra seat per month
  dodoProductId: {
    monthly: string;
    annual: string;
    seatAddon?: string;
  };
}

/**
 * Product IDs configured in Dodo dashboard.
 * These are public config, not secrets.
 */
export const PLANS: Record<Exclude<Tier, 'free'>, PlanConfig> = {
  solo: {
    tier: 'solo',
    name: 'Solo',
    seatsIncluded: 1,
    monthly: 4900,
    annual: 47000,
    seatAddonMonthly: 0,
    dodoProductId: {
      monthly: 'pdt_solo_monthly',
      annual: 'pdt_solo_annual',
    },
  },
  pro: {
    tier: 'pro',
    name: 'Pro',
    seatsIncluded: 2,
    monthly: 9900,
    annual: 95000,
    seatAddonMonthly: 0,
    dodoProductId: {
      monthly: 'pdt_pro_monthly',
      annual: 'pdt_pro_annual',
    },
  },
  team: {
    tier: 'team',
    name: 'Team',
    seatsIncluded: 5,
    monthly: 19900,
    annual: 191000,
    seatAddonMonthly: 3900,
    dodoProductId: {
      monthly: 'pdt_team_monthly',
      annual: 'pdt_team_annual',
      seatAddon: 'pdt_team_seat_addon',
    },
  },
} as const;

export function getPlanAmount(tier: Exclude<Tier, 'free'>, cycle: BillingCycle): number {
  const plan = PLANS[tier];
  return cycle === 'annual' ? plan.annual : plan.monthly;
}

/** Reverse-lookup: find tier from a Dodo product ID */
export function getTierByProductId(productId: string): Exclude<Tier, 'free'> | undefined {
  for (const plan of Object.values(PLANS)) {
    if (
      plan.dodoProductId.monthly === productId ||
      plan.dodoProductId.annual === productId ||
      plan.dodoProductId.seatAddon === productId
    ) {
      return plan.tier;
    }
  }
  return undefined;
}
