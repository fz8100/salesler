import { useAppSelector } from '@/store/hooks';
import { canUseFeature, getEffectiveLimit, FEATURE_INFO } from '@/lib/pricing';
import type { FeatureKey, LimitKey, Tier } from '@/lib/pricing';

/**
 * GAP-17: Central feature access hook.
 * Provides tier-aware feature checks for any component.
 */
export function useFeatureAccess() {
  const user = useAppSelector((s) => s.auth.user);
  const tier = (user?.tier ?? 'free') as Tier;

  return {
    tier,

    /** Check if a feature is available for the current tier */
    canUse(feature: FeatureKey): boolean {
      return canUseFeature(tier, feature);
    },

    /** Get the effective limit for a resource (null = unlimited) */
    getLimit(limit: LimitKey): number | null {
      return getEffectiveLimit(tier, limit);
    },

    /** Get the minimum tier required for a feature */
    requiredTier(feature: FeatureKey): Tier {
      return FEATURE_INFO[feature]?.requiredTier ?? 'solo';
    },

    /** Check if user is on free tier */
    isFree: tier === 'free',

    /** Check if user is on a paid tier (solo or team) */
    isPaid: tier !== 'free',
  };
}
