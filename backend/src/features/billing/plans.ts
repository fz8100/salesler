import type { Tier } from '@/constants';
import type { BillingCycle } from './billing.types';

export interface PlanConfig {
  tier: Exclude<Tier, 'free'>;
  name: string;
  seatsIncluded: number;
  monthly: number; // cents
  annual: number; // cents (total per year)
  seatAddonMonthly: number; // cents per extra seat per month
  minimumSeats: number;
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
    monthly: 4900,         // $49.00
    annual: 46800,         // $468/year ($39/month equivalent)
    seatAddonMonthly: 0,
    minimumSeats: 1,
    dodoProductId: {
      monthly: 'pdt_solo_monthly',
      annual: 'pdt_solo_annual',
    },
  },
  team: {
    tier: 'team',
    name: 'Team',
    seatsIncluded: 0,      // pure per-seat pricing
    monthly: 4900,         // $49.00 per seat
    annual: 46800,         // $468/year per seat ($39/month equivalent)
    seatAddonMonthly: 4900, // $49.00 per seat
    minimumSeats: 2,       // $98/month minimum
    dodoProductId: {
      monthly: 'pdt_team_monthly',
      annual: 'pdt_team_annual',
      seatAddon: 'pdt_team_seat_addon',
    },
  },
} as const;

/**
 * Get the total plan amount for a given tier, cycle, and seat count.
 * For Team tier, amount = seatCount * per-seat price.
 */
export function getPlanAmount(tier: Exclude<Tier, 'free'>, cycle: BillingCycle, seatCount = 1): number {
  const plan = PLANS[tier];
  const perUnit = cycle === 'annual' ? plan.annual : plan.monthly;
  if (tier === 'team') {
    const seats = Math.max(seatCount, plan.minimumSeats);
    return perUnit * seats;
  }
  return perUnit;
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
