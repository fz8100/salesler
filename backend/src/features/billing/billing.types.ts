import type { Tier } from '@/constants';

export type SubscriptionStatus =
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'incomplete'
  | 'paused';

export type BillingCycle = 'monthly' | 'annual';

export interface SubscriptionRecord {
  workspaceId: string;
  dodoSubscriptionId: string;
  dodoCustomerId: string;
  tier: Tier;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  seatsIncluded: number;
  seatsAddOn: number;
  amount: number;
  currency: string;
  // GAP-55: Payment failure escalation tracking
  paymentFailureCount?: number;
  lastPaymentFailureAt?: string;
  // GAP-44/45: Trial support
  trialStartedAt?: string;
  trialExpiresAt?: string;
  trialExtendedOnce?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookEventRecord {
  eventId: string;
  eventType: string;
  processed: boolean;
  processedAt?: string;
  // S20.06: Store raw payload for debugging/audit
  payload?: Record<string, unknown>;
  expiresAt: number; // TTL — 30 days
}

export interface InvoiceRecord {
  workspaceId: string;
  invoiceId: string;
  dodoInvoiceId: string;
  amount: number;
  currency: string;
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  date: string;
  pdfUrl?: string;
  periodStart: string;
  periodEnd: string;
}

export interface DodoEvent {
  id: string;
  type: string;
  data: Record<string, unknown>;
  created_at: string;
}

/** Tier ordering for comparison (higher = more features) */
export const TIER_ORDER: Record<Tier, number> = {
  free: 0,
  solo: 1,
  team: 2,
} as const;
