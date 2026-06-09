import { TIER_LIMITS } from '@/constants';
import { env } from '@/lib/env';
import { getTodayInTimezone } from '@/lib/timestamps';
import { TierLimitError, NotFoundError, ValidationError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { dashboardRepository } from './dashboard.repository';
import { scoreDeals } from './attention.scorer';
import { getAiReasons } from './attention.reasons';
import { generateBriefForUser } from './brief.generator';
import { computeStats, fetchActivity } from './dashboard.stats';
import type { AuthContext } from '@/features/auth/auth.types';
import type { AttentionCard, BriefRecord, ReminderRecord, BriefPreferences } from './dashboard.types';
import type { SnoozeInput, PreferencesUpdateInput } from './dashboard.schemas';
import type { ActivityRecord } from '@/features/deals/deal.types';
import type { DashboardStats, ActivityItem } from './dashboard.stats';

export type { DashboardStats, ActivityItem };

export const dashboardService = {
  // ─── Brief ───

  async getBrief(ctx: AuthContext): Promise<BriefRecord | null> {
    const limits = TIER_LIMITS[ctx.tier];
    if (!limits.brief) {
      throw new TierLimitError('Daily brief requires Pro or Team plan');
    }

    const user = await userRepository.getById(ctx.userId);
    const today = getTodayInTimezone(user?.timezone ?? 'UTC');
    return dashboardRepository.getBrief(ctx.workspaceId, ctx.userId, today);
  },

  async regenerateBrief(ctx: AuthContext): Promise<BriefRecord | null> {
    const limits = TIER_LIMITS[ctx.tier];
    if (!limits.brief) {
      throw new TierLimitError('Daily brief requires Pro or Team plan');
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

  // ─── Attention ───

  async getAttentionCards(ctx: AuthContext, limit: number): Promise<AttentionCard[]> {
    // Parallelize independent DDB reads (H-15)
    const [{ items: allDeals }, dismissals, { items: proposals }] = await Promise.all([
      dealRepository.list(ctx.workspaceId, { limit: 200 }),
      dashboardRepository.listDismissals(ctx.workspaceId, ctx.userId),
      proposalRepository.list(ctx.workspaceId, { limit: 200 }),
    ]);

    const openDeals = allDeals.filter((d) => d.status === 'open' && !d.deletedAt && !d.userArchived);

    if (openDeals.length === 0) return [];

    // Filter out dismissed/snoozed deals
    const now = new Date().toISOString();
    const activeDismissals = new Set(
      dismissals
        .filter((d) => {
          if (d.action === 'dismissed') return true; // TTL handles expiry
          if (d.action === 'snoozed' && d.snoozeUntil && d.snoozeUntil > now) return true;
          return false;
        })
        .map((d) => d.dealId),
    );

    const filteredDeals = openDeals.filter((d) => !activeDismissals.has(d.dealId));

    // Get activities for each deal in parallel
    const activityEntries = await Promise.all(
      filteredDeals.slice(0, 20).map(async (deal) => {
        const { items } = await activityRepository.listByDeal(ctx.workspaceId, deal.dealId, { limit: 5 });
        return [deal.dealId, items] as const;
      }),
    );
    const activitiesMap = new Map<string, ActivityRecord[]>(activityEntries);
    const proposalInfos = proposals.map((p) => ({
      dealId: p.dealId ?? '',
      status: p.status,
      lastViewedAt: p.lastViewedAt,
      sentAt: p.sentAt,
    }));

    // Score deals
    const scored = scoreDeals(filteredDeals, activitiesMap, proposalInfos);
    const topScored = scored.slice(0, limit);

    // Build attention cards
    const cards: AttentionCard[] = topScored.map((s) => {
      const deal = filteredDeals.find((d) => d.dealId === s.dealId)!;
      return {
        dealId: deal.dealId,
        dealName: deal.name,
        value: deal.value,
        stage: deal.stage,
        stageName: deal.stageName,
        score: s.score,
        factors: s.factors,
        factorBreakdown: s.factorBreakdown,
      };
    });

    // Add AI reasons for Pro/Team
    const limits = TIER_LIMITS[ctx.tier];
    if (limits.aiReasons && cards.length > 0) {
      try {
        const aiReasons = await getAiReasons(ctx.workspaceId, cards);
        for (const card of cards) {
          const reason = aiReasons.find((r) => r.dealId === card.dealId);
          if (reason) card.aiReason = reason.reason;
        }
      } catch (err) {
        logger.error('AI attention reasoning failed', { error: err });
        // H-42: Re-throw in non-production so devs notice failures immediately
        if (env.STAGE !== 'prod') throw err;
      }
    }

    return cards;
  },

  async snoozeDeal(ctx: AuthContext, dealId: string, input: SnoozeInput): Promise<void> {
    const durationMs: Record<string, number> = {
      '1d': 1 * 24 * 60 * 60 * 1000,
      '3d': 3 * 24 * 60 * 60 * 1000,
      '1w': 7 * 24 * 60 * 60 * 1000,
    };

    const snoozeUntil = new Date(Date.now() + durationMs[input.duration]!).toISOString();
    const expiresAt = Math.floor((Date.now() + durationMs[input.duration]!) / 1000);

    await dashboardRepository.putDismiss({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      dealId,
      action: 'snoozed',
      snoozeUntil,
      createdAt: new Date().toISOString(),
      expiresAt,
    });
  },

  async dismissDeal(ctx: AuthContext, dealId: string): Promise<void> {
    // Dismiss until end of today UTC
    const endOfDay = new Date();
    endOfDay.setUTCHours(23, 59, 59, 999);
    const expiresAt = Math.floor(endOfDay.getTime() / 1000);

    await dashboardRepository.putDismiss({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      dealId,
      action: 'dismissed',
      createdAt: new Date().toISOString(),
      expiresAt,
    });
  },

  // ─── Reminders ───

  async getReminders(ctx: AuthContext): Promise<ReminderRecord[]> {
    const limits = TIER_LIMITS[ctx.tier];
    if (!limits.reminders) {
      throw new TierLimitError('Reminders require Solo plan or higher');
    }

    const reminders = await dashboardRepository.listRemindersByUser(ctx.workspaceId, ctx.userId);

    // Filter out snoozed reminders that haven't expired yet
    const now = new Date().toISOString();
    const filtered = reminders.filter((r) => {
      if (r.status === 'snoozed' && r.snoozeUntil && r.snoozeUntil > now) return false;
      return true;
    });

    // Deduplicate by dealId+type — keep the most recent, clean up old duplicates
    const seen = new Map<string, ReminderRecord>();
    const duplicateIds: string[] = [];

    for (const r of filtered) {
      const key = `${r.dealId}#${r.type}`;
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, r);
      } else {
        // Keep the newer one, mark the older for cleanup
        const existingTime = new Date(existing.updatedAt).getTime();
        const currentTime = new Date(r.updatedAt).getTime();
        if (currentTime > existingTime) {
          duplicateIds.push(existing.reminderId);
          seen.set(key, r);
        } else {
          duplicateIds.push(r.reminderId);
        }
      }
    }

    // Background cleanup of legacy duplicates (fire-and-forget)
    if (duplicateIds.length > 0) {
      Promise.all(
        duplicateIds.map((id) =>
          dashboardRepository.updateReminder(ctx.workspaceId, id, {
            status: 'resolved',
            updatedAt: now,
            expiresAt: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60, // 7-day TTL
          }),
        ),
      ).catch((err) => logger.warn('Failed to clean up duplicate reminders', { err }));
    }

    return Array.from(seen.values());
  },

  async snoozeReminder(ctx: AuthContext, reminderId: string, input: SnoozeInput): Promise<void> {
    const limits = TIER_LIMITS[ctx.tier];
    if (!limits.reminders) {
      throw new TierLimitError('Reminders require Solo plan or higher');
    }

    const reminder = await dashboardRepository.getReminder(ctx.workspaceId, reminderId);
    if (!reminder || reminder.userId !== ctx.userId) {
      throw new NotFoundError('Reminder not found');
    }

    if (reminder.snoozeCount >= 3) {
      throw new ValidationError('Maximum 3 snoozes per reminder');
    }

    const durationMs: Record<string, number> = {
      '1d': 1 * 24 * 60 * 60 * 1000,
      '3d': 3 * 24 * 60 * 60 * 1000,
      '1w': 7 * 24 * 60 * 60 * 1000,
    };

    await dashboardRepository.updateReminder(ctx.workspaceId, reminderId, {
      status: 'snoozed',
      snoozeUntil: new Date(Date.now() + durationMs[input.duration]!).toISOString(),
      snoozeCount: reminder.snoozeCount + 1,
      updatedAt: new Date().toISOString(),
    });
  },

  async dismissReminder(ctx: AuthContext, reminderId: string): Promise<void> {
    const limits = TIER_LIMITS[ctx.tier];
    if (!limits.reminders) {
      throw new TierLimitError('Reminders require Solo plan or higher');
    }

    const reminder = await dashboardRepository.getReminder(ctx.workspaceId, reminderId);
    if (!reminder || reminder.userId !== ctx.userId) {
      throw new NotFoundError('Reminder not found');
    }

    await dashboardRepository.updateReminder(ctx.workspaceId, reminderId, {
      status: 'dismissed',
      updatedAt: new Date().toISOString(),
      expiresAt: Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
    });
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
