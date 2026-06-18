export const DEAL_STAGES = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'] as const;
export type DealStage = (typeof DEAL_STAGES)[number];

export const TIERS = ['free', 'solo', 'team'] as const;
export type Tier = (typeof TIERS)[number];

export const ROLES = ['owner', 'member'] as const;
export type Role = (typeof ROLES)[number];

// ---------------------------------------------------------------------------
// Feature keys – every boolean gate in the PRICING object below
// ---------------------------------------------------------------------------
export type FeatureKey =
  | 'ai_email_classification'
  | 'auto_built_pipeline'
  | 'ai_follow_up_drafts'
  | 'ai_proposal_generation'
  | 'ai_daily_brief'
  | 'smart_reminders'
  | 'voice_memos'
  | 'brand_voice_tuning'
  | 'multi_pipeline'
  | 'multi_workspace'
  | 'audit_log'
  | 'api_access'
  | 'custom_proposal_branding'
  | 'lead_routing'
  | 'shared_pipeline'
  | 'team_features';

// ---------------------------------------------------------------------------
// Limit keys – every numeric / per-seat limit in the PRICING object
// ---------------------------------------------------------------------------
export type LimitKey =
  | 'active_deals'
  | 'total_contacts'
  | 'companies'
  | 'gmail_accounts'
  | 'calendar_accounts'
  | 'pipelines'
  | 'workspaces'
  | 'storage_gb'
  | 'email_history_days'
  | 'slack_channels'
  | 'ai_proposals_per_month'
  | 'voice_memos_per_month'
  | 'ai_followup_drafts';

// ---------------------------------------------------------------------------
// Per-tier pricing config (central source of truth)
// ---------------------------------------------------------------------------
export interface TierPricing {
  name: string;
  price: number;           // monthly $ amount (per seat for team)
  annual_price: number;    // monthly-equivalent $ amount on annual plan
  user_limit: number | null;  // null = unlimited
  minimum_seats?: number;
  seat_addon_price: number | null;
  limits: Record<LimitKey, number | null>;  // null = unlimited
  features: Record<FeatureKey, boolean>;
}

export const PRICING: Record<Tier, TierPricing> = {
  free: {
    name: 'Free',
    price: 0,
    annual_price: 0,
    user_limit: 1,
    seat_addon_price: null,
    limits: {
      active_deals: 100,
      total_contacts: 1000,
      companies: 500,
      gmail_accounts: 1,
      calendar_accounts: 1,
      pipelines: 1,
      workspaces: 1,
      storage_gb: 1,
      email_history_days: 90,
      slack_channels: 1,
      ai_proposals_per_month: 0,
      voice_memos_per_month: 0,
      ai_followup_drafts: 0,
    },
    features: {
      ai_email_classification: false,
      auto_built_pipeline: false,
      ai_follow_up_drafts: false,
      ai_proposal_generation: false,
      ai_daily_brief: false,
      smart_reminders: false,
      voice_memos: false,
      brand_voice_tuning: false,
      multi_pipeline: false,
      multi_workspace: false,
      audit_log: false,
      api_access: false,
      custom_proposal_branding: false,
      lead_routing: false,
      shared_pipeline: false,
      team_features: false,
    },
  },
  solo: {
    name: 'Solo',
    price: 49,
    annual_price: 39,
    user_limit: 1,
    seat_addon_price: null,
    limits: {
      active_deals: null,
      total_contacts: null,
      companies: null,
      gmail_accounts: 3,
      calendar_accounts: 2,
      pipelines: 3,
      workspaces: 1,
      storage_gb: 10,
      email_history_days: null,
      slack_channels: 5,
      ai_proposals_per_month: 25,
      voice_memos_per_month: 50,
      ai_followup_drafts: null,
    },
    features: {
      ai_email_classification: true,
      auto_built_pipeline: true,
      ai_follow_up_drafts: true,
      ai_proposal_generation: true,
      ai_daily_brief: true,
      smart_reminders: true,
      voice_memos: true,
      brand_voice_tuning: true,
      multi_pipeline: true,
      multi_workspace: false,
      audit_log: false,
      api_access: false,
      custom_proposal_branding: true,
      lead_routing: false,
      shared_pipeline: false,
      team_features: false,
    },
  },
  team: {
    name: 'Team',
    price: 49,          // per seat
    annual_price: 39,   // per seat
    user_limit: null,   // unlimited
    minimum_seats: 2,
    seat_addon_price: 49,
    limits: {
      active_deals: null,
      total_contacts: null,
      companies: null,
      gmail_accounts: 5,       // per seat
      calendar_accounts: 3,    // per seat
      pipelines: null,
      workspaces: 3,
      storage_gb: 50,          // per seat
      email_history_days: null,
      slack_channels: null,
      ai_proposals_per_month: 100,    // per seat
      voice_memos_per_month: 200,     // per seat
      ai_followup_drafts: null,
    },
    features: {
      ai_email_classification: true,
      auto_built_pipeline: true,
      ai_follow_up_drafts: true,
      ai_proposal_generation: true,
      ai_daily_brief: true,
      smart_reminders: true,
      voice_memos: true,
      brand_voice_tuning: true,
      multi_pipeline: true,
      multi_workspace: true,
      audit_log: true,
      api_access: true,
      custom_proposal_branding: true,
      lead_routing: true,
      shared_pipeline: true,
      team_features: true,
    },
  },
};

// ---------------------------------------------------------------------------
// Per-seat limit keys — these limits are multiplied by seat count for Team
// ---------------------------------------------------------------------------
export const PER_SEAT_LIMITS: LimitKey[] = [
  'gmail_accounts',
  'calendar_accounts',
  'storage_gb',
  'ai_proposals_per_month',
  'voice_memos_per_month',
];

// ---------------------------------------------------------------------------
// Feature gate helpers
// ---------------------------------------------------------------------------

/** Check if a feature is available for a given tier */
export function canUseFeature(tier: Tier, feature: FeatureKey): boolean {
  if (!PRICING[tier]) return false;
  return PRICING[tier].features[feature];
}

/**
 * Check if a workspace is within a usage limit.
 * For Team-tier per-seat limits, pass seatCount.
 */
export function isWithinLimit(
  tier: Tier,
  limit: LimitKey,
  currentUsage: number,
  seatCount?: number,
): boolean {
  if (!PRICING[tier]) return false;
  const raw = PRICING[tier].limits[limit];
  if (raw === null) return true; // unlimited
  const effective = (PER_SEAT_LIMITS.includes(limit) && tier === 'team' && seatCount)
    ? raw * seatCount
    : raw;
  return currentUsage < effective;
}

/**
 * Get the effective limit for a tier (with optional seat multiplier).
 * Returns null if unlimited.
 */
export function getEffectiveLimit(
  tier: Tier,
  limit: LimitKey,
  seatCount?: number,
): number | null {
  if (!PRICING[tier]) return null;
  const raw = PRICING[tier].limits[limit];
  if (raw === null) return null;
  return (PER_SEAT_LIMITS.includes(limit) && tier === 'team' && seatCount)
    ? raw * seatCount
    : raw;
}

/**
 * Get remaining quota for a usage-based limit.
 * Returns null if unlimited.
 */
export function getRemainingQuota(
  tier: Tier,
  limit: LimitKey,
  currentUsage: number,
  seatCount?: number,
): number | null {
  const effective = getEffectiveLimit(tier, limit, seatCount);
  if (effective === null) return null;
  return Math.max(0, effective - currentUsage);
}

export const PAGINATION_DEFAULT_LIMIT = 50;
export const PAGINATION_MAX_LIMIT = 200;
