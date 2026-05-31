import { TIER_LIMITS } from '@/constants';
import { TierLimitError, NotFoundError, ValidationError } from '@/lib/errors';
import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { recordUsage } from '@/features/ai/usage.service';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { dashboardRepository } from './dashboard.repository';
import { scoreDeals } from './attention.scorer';
import { ATTENTION_SYSTEM_PROMPT, buildAttentionUserPrompt } from './attention.prompts';
import { generateBriefForUser } from './brief.generator';
import type { AuthContext } from '@/features/auth/auth.types';
import type { AttentionCard, BriefRecord, ReminderRecord, BriefPreferences } from './dashboard.types';
import type { SnoozeInput, PreferencesUpdateInput } from './dashboard.schemas';
import type { ActivityRecord } from '@/features/deals/deal.types';

export const dashboardService = {
  // ─── Brief ───

  async getBrief(ctx: AuthContext): Promise<BriefRecord | null> {
    const limits = TIER_LIMITS[ctx.tier];
    if (!limits.brief) {
      throw new TierLimitError('Daily brief requires Pro or Team plan');
    }

    const today = new Date().toISOString().split('T')[0]!;
    return dashboardRepository.getBrief(ctx.workspaceId, ctx.userId, today);
  },

  async regenerateBrief(ctx: AuthContext): Promise<BriefRecord | null> {
    const limits = TIER_LIMITS[ctx.tier];
    if (!limits.brief) {
      throw new TierLimitError('Daily brief requires Pro or Team plan');
    }

    const today = new Date().toISOString().split('T')[0]!;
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
    // Get open deals
    const { items: allDeals } = await dealRepository.list(ctx.workspaceId, { limit: 200 });
    const openDeals = allDeals.filter((d) => d.status === 'open' && !d.deletedAt && !d.userArchived);

    if (openDeals.length === 0) return [];

    // Get dismissals/snoozes
    const dismissals = await dashboardRepository.listDismissals(ctx.workspaceId, ctx.userId);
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

    // Get activities for each deal
    const activitiesMap = new Map<string, ActivityRecord[]>();
    for (const deal of filteredDeals.slice(0, 20)) {
      const { items } = await activityRepository.listByDeal(ctx.workspaceId, deal.dealId, { limit: 5 });
      activitiesMap.set(deal.dealId, items);
    }

    // Get proposals
    const { items: proposals } = await proposalRepository.list(ctx.workspaceId, { limit: 200 });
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
        // Continue without AI reasons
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
    return reminders.filter((r) => {
      if (r.status === 'snoozed' && r.snoozeUntil && r.snoozeUntil > now) return false;
      return true;
    });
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
};

// ─── Helpers ───

async function getAiReasons(
  workspaceId: string,
  cards: AttentionCard[],
): Promise<{ dealId: string; reason: string }[]> {
  const prompt = buildAttentionUserPrompt(
    cards.map((c) => ({
      dealId: c.dealId,
      dealName: c.dealName,
      value: c.value,
      stage: c.stageName,
      factors: c.factors,
    })),
  );

  const response = await anthropic.messages.create({
    model: MODELS.HAIKU,
    max_tokens: 300,
    temperature: 0.3,
    system: [{ type: 'text', text: ATTENTION_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: prompt }],
  });

  await recordUsage({
    workspaceId,
    feature: 'attention_reasoning',
    model: MODELS.HAIKU,
    usage: {
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
      cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
    },
  });

  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');

  try {
    return JSON.parse(text) as { dealId: string; reason: string }[];
  } catch {
    logger.warn('Failed to parse AI attention reasons', { text });
    return [];
  }
}
