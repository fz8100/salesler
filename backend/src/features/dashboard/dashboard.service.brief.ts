import { canUseFeature } from '@/constants';
import { getTodayInTimezone } from '@/lib/timestamps';
import { TierLimitError, ValidationError } from '@/lib/errors';
import { userRepository } from '@/features/auth/auth.repository';
import { dashboardRepository } from './dashboard.repository';
import { generateBriefForUser } from './brief.generator';
import { computeStats, fetchActivity } from './dashboard.stats';
import type { AuthContext } from '@/features/auth/auth.types';
import type { BriefRecord, BriefPreferences } from './dashboard.types';
import type { PreferencesUpdateInput } from './dashboard.schemas';
import type { DashboardStats, ActivityItem } from './dashboard.stats';

export type { DashboardStats, ActivityItem };

export const dashboardService = {
  // ─── Brief ───

  async getBrief(ctx: AuthContext): Promise<BriefRecord | null> {
    if (!canUseFeature(ctx.tier, 'ai_daily_brief')) {
      throw new TierLimitError('Daily brief requires Solo plan or higher');
    }

    const user = await userRepository.getById(ctx.userId);
    const today = getTodayInTimezone(user?.timezone ?? 'UTC');
    return dashboardRepository.getBrief(ctx.workspaceId, ctx.userId, today);
  },

  async regenerateBrief(ctx: AuthContext): Promise<BriefRecord | null> {
    if (!canUseFeature(ctx.tier, 'ai_daily_brief')) {
      throw new TierLimitError('Daily brief requires Solo plan or higher');
    }

    const user = await userRepository.getById(ctx.userId);
    const today = getTodayInTimezone(user?.timezone ?? 'UTC');
    const existing = await dashboardRepository.getBrief(ctx.workspaceId, ctx.userId, today);

    if (existing && existing.regenerateCount >= 3) {
      throw new ValidationError('Maximum 3 regenerations per day');
    }

    if (existing) {
      await dashboardRepository.incrementRegenerateCount(ctx.workspaceId, ctx.userId, today);
    }

    return generateBriefForUser(ctx.workspaceId, ctx.userId);
  },

  // ─── Preferences ───

  async getPreferences(ctx: AuthContext): Promise<BriefPreferences> {
    const user = await userRepository.getById(ctx.userId);
    return {
      timezone: user?.timezone ?? 'UTC',
      briefEnabled: user?.briefEnabled ?? true,
      briefHour: user?.briefHour ?? 6,
    };
  },

  async updatePreferences(ctx: AuthContext, input: PreferencesUpdateInput): Promise<BriefPreferences> {
    await userRepository.update(ctx.userId, {
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.briefEnabled !== undefined ? { briefEnabled: input.briefEnabled } : {}),
      ...(input.briefHour !== undefined ? { briefHour: input.briefHour } : {}),
      updatedAt: new Date().toISOString(),
    });

    const user = await userRepository.getById(ctx.userId);
    return {
      timezone: user?.timezone ?? input.timezone ?? 'UTC',
      briefEnabled: user?.briefEnabled ?? input.briefEnabled ?? true,
      briefHour: user?.briefHour ?? input.briefHour ?? 6,
    };
  },

  // ─── Stats ───

  async getStats(ctx: AuthContext): Promise<DashboardStats> {
    return computeStats(ctx);
  },

  // ─── Activity ───

  async getActivity(ctx: AuthContext, limit: number): Promise<ActivityItem[]> {
    return fetchActivity(ctx, limit);
  },
};
