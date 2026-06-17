import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError } from '@/lib/errors';
import { dealRepository } from './deal.repository';
import { activityRepository } from './activity.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { ActivityRecord } from './deal.types';
import type { AddNoteInput } from './deal.schemas';

export const dealContextService = {
  async addNote(
    ctx: AuthContext,
    dealId: string,
    input: AddNoteInput,
  ): Promise<ActivityRecord> {
    const existing = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const now = new Date().toISOString();
    const activity: ActivityRecord = {
      activityId: `act_${ulid()}`,
      dealId,
      workspaceId: ctx.workspaceId,
      type: 'note_added',
      title: 'Note added',
      description: input.body,
      userId: ctx.userId,
      userName: undefined,
      createdAt: now,
    };

    await activityRepository.create(activity);
    logger.info('Note added to deal', { dealId, workspaceId: ctx.workspaceId });
    return activity;
  },

  // M-13: Return distinct "no activity" indicator vs empty pagination result
  async listActivities(
    ctx: AuthContext,
    dealId: string,
    opts: { cursor?: string; limit?: number },
  ): Promise<{ activities: ActivityRecord[]; cursor?: string; hasActivity: boolean }> {
    // Verify deal exists
    const deal = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!deal || deal.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const result = await activityRepository.listByDeal(ctx.workspaceId, dealId, {
      cursor: opts.cursor,
      limit: opts.limit,
    });

    // hasActivity is true if there are items on this page, or if this is a
    // paginated request (cursor was provided) — meaning earlier pages had data.
    const hasActivity = result.items.length > 0 || !!opts.cursor;

    return { activities: result.items, cursor: result.cursor, hasActivity };
  },

  async getProvenance(
    ctx: AuthContext,
    dealId: string,
  ): Promise<{
    sourceEmailId?: string;
    sourceClassifierConfidence?: number;
    aiSuggestedStage?: string;
    source: string;
  }> {
    const deal = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!deal || deal.deletedAt) {
      throw new NotFoundError('Deal not found');
    }
    return {
      sourceEmailId: deal.sourceEmailId,
      sourceClassifierConfidence: deal.sourceClassifierConfidence,
      aiSuggestedStage: deal.aiSuggestedStage,
      source: deal.source,
    };
  },

  async exportDealsCSV(
    ctx: AuthContext,
    opts: { stage?: string; q?: string },
  ): Promise<string> {
    // Fetch all matching deals (up to 5000)
    const result = await dealRepository.list(ctx.workspaceId, {
      search: opts.q,
      stage: opts.stage,
      limit: 5000,
    });

    const headers = ['Deal Name', 'Value ($)', 'Stage', 'Contact', 'Company', 'Status', 'Created', 'Close Date', 'Tags'];
    const rows = result.items.map((d) => [
      `"${(d.name ?? '').replace(/"/g, '""')}"`,
      (d.value / 100).toFixed(2),
      d.stageName,
      `"${(d.contactName ?? '').replace(/"/g, '""')}"`,
      `"${(d.companyName ?? '').replace(/"/g, '""')}"`,
      d.status,
      d.createdAt,
      d.closeDate ?? '',
      `"${d.tags.join(', ')}"`,
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  },
};
