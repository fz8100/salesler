import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError, AuthorizationError, ConflictError, ValidationError } from '@/lib/errors';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { auditLog } from '@/features/audit/audit.service';
import { notifySlack } from '@/features/slack/slack.notify';
import { dispatchNotification } from '@/features/notifications/notification.dispatcher';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { dealRepository } from './deal.repository';
import { activityRepository } from './activity.repository';
import { stagesRepository } from './stages.repository';
import { onboardingAnalyticsService } from '@/features/onboarding/analytics.service';
import type { AuthContext } from '@/features/auth/auth.types';
import type { DealRecord, ActivityRecord, PipelineStage } from './deal.types';
import type {
  CreateDealInput,
  UpdateDealInput,
  CloseDealInput,
  AddNoteInput,
  CreateStageInput,
  UpdateStageInput,
} from './deal.schemas';

function buildSearchField(parts: (string | undefined)[]): string {
  return parts.filter(Boolean).join(' ').toLowerCase();
}

export const dealService = {
  // ─── Deals ───

  async createDeal(ctx: AuthContext, input: CreateDealInput): Promise<DealRecord> {
    const dealId = `dl_${ulid()}`;
    const now = new Date().toISOString();

    // Validate stage exists
    const stagesRecord = await stagesRepository.get(ctx.workspaceId);
    const stage = stagesRecord.stages.find((s) => s.id === input.stage);
    if (!stage) {
      throw new NotFoundError('Pipeline stage not found');
    }

    const deal: DealRecord = {
      dealId,
      workspaceId: ctx.workspaceId,
      name: input.name,
      value: input.value ?? 0,
      stage: stage.id,
      stageName: stage.name,
      contactId: input.contactId,
      contactName: input.contactName,
      companyId: input.companyId,
      companyName: input.companyName,
      closeDate: input.closeDate,
      notes: input.notes,
      tags: input.tags ?? [],
      source: 'manual',
      status: 'open',
      daysInStage: 0,
      stageEnteredAt: now,
      _search: buildSearchField([input.name, input.contactName, input.companyName]),
      createdAt: now,
      updatedAt: now,
    };

    await dealRepository.create(deal);

    // Add "created" activity
    await activityRepository.create({
      activityId: `act_${ulid()}`,
      dealId,
      workspaceId: ctx.workspaceId,
      type: 'created',
      title: `Deal "${input.name}" created`,
      userId: ctx.userId,
      userName: undefined,
      createdAt: now,
    });

    // Broadcast real-time event (fire-and-forget — don't fail deal creation if WS is down)
    publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
      type: REALTIME_EVENTS.DEAL_CREATED,
      dealId,
      workspaceId: ctx.workspaceId,
      deal: {
        dealId: deal.dealId,
        name: deal.name,
        value: deal.value,
        stage: deal.stage,
        stageName: deal.stageName,
        status: deal.status,
      },
    }).catch((err) => logger.warn('Failed to publish deal.created realtime event', { err, dealId }));

    auditLog(ctx, {
      eventType: 'deal.created',
      entityType: 'deal',
      entityId: dealId,
      metadata: { dealName: input.name, value: input.value, source: 'manual' },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    // Fix 5.7: Track aha moment (fire-and-forget)
    onboardingAnalyticsService
      .recordAhaMoment(ctx.userId, 'first_deal_created', { dealId })
      .catch((err) => logger.warn('Failed to record aha moment', { err }));

    logger.info('Deal created', { dealId, workspaceId: ctx.workspaceId });
    return deal;
  },

  async getDeal(ctx: AuthContext, dealId: string): Promise<DealRecord> {
    const deal = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!deal || deal.deletedAt) {
      throw new NotFoundError('Deal not found');
    }
    return deal;
  },

  async listDeals(
    ctx: AuthContext,
    opts: { q?: string; stage?: string; cursor?: string; limit?: number },
  ): Promise<{ deals: DealRecord[]; cursor?: string }> {
    const result = await dealRepository.list(ctx.workspaceId, {
      search: opts.q,
      stage: opts.stage,
      cursor: opts.cursor,
      limit: opts.limit,
    });
    return { deals: result.items, cursor: result.cursor };
  },

  async updateDeal(
    ctx: AuthContext,
    dealId: string,
    input: UpdateDealInput,
  ): Promise<void> {
    const existing = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const now = new Date().toISOString();
    const updates: Record<string, unknown> = {
      ...input,
      updatedAt: now,
    };

    // Handle stage change
    if (input.stage && input.stage !== existing.stage) {
      const stagesRecord = await stagesRepository.get(ctx.workspaceId);
      const newStage = stagesRecord.stages.find((s) => s.id === input.stage);
      if (!newStage) {
        throw new NotFoundError('Pipeline stage not found');
      }

      // Reject moves to terminal stages unless status and wonLostReason are provided
      // (terminal stage transitions must go through the closeDeal endpoint)
      if (newStage.isTerminal) {
        throw new ValidationError(
          'Cannot move deal to a terminal stage via update. Use the close deal endpoint with a reason.',
        );
      }

      updates.stageName = newStage.name;
      updates.stageEnteredAt = now;
      updates.daysInStage = 0;

      // Add stage_changed activity
      await activityRepository.create({
        activityId: `act_${ulid()}`,
        dealId,
        workspaceId: ctx.workspaceId,
        type: 'stage_changed',
        title: `Stage changed from ${existing.stageName} to ${newStage.name}`,
        metadata: {
          fromStage: existing.stage,
          fromStageName: existing.stageName,
          toStage: newStage.id,
          toStageName: newStage.name,
        },
        userId: ctx.userId,
        userName: undefined,
        createdAt: now,
      });
    }

    // Handle value change
    if (input.value !== undefined && input.value !== existing.value) {
      await activityRepository.create({
        activityId: `act_${ulid()}`,
        dealId,
        workspaceId: ctx.workspaceId,
        type: 'value_updated',
        title: `Value updated from ${existing.value} to ${input.value}`,
        metadata: { fromValue: existing.value, toValue: input.value },
        userId: ctx.userId,
        userName: undefined,
        createdAt: now,
      });
    }

    // Rebuild search field
    updates._search = buildSearchField([
      input.name ?? existing.name,
      input.contactName ?? existing.contactName,
      input.companyName ?? existing.companyName,
    ]);

    await dealRepository.update(ctx.workspaceId, dealId, updates as Parameters<typeof dealRepository.update>[2]);

    // Broadcast real-time event (stage_changed takes priority for more specific UI handling)
    const eventType = (input.stage && input.stage !== existing.stage)
      ? REALTIME_EVENTS.DEAL_STAGE_CHANGED
      : REALTIME_EVENTS.DEAL_UPDATED;

    publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
      type: eventType,
      dealId,
      workspaceId: ctx.workspaceId,
      changes: { stage: input.stage, stageName: updates.stageName, value: input.value, name: input.name },
      oldStage: existing.stage,
      oldStageName: existing.stageName,
    }).catch((err) => logger.warn('Failed to publish deal update realtime event', { err, dealId }));

    const auditEventType = (input.stage && input.stage !== existing.stage)
      ? 'deal.stage_changed'
      : 'deal.updated';
    auditLog(ctx, {
      eventType: auditEventType,
      entityType: 'deal',
      entityId: dealId,
      metadata: {
        dealName: input.name ?? existing.name,
        ...(input.stage && input.stage !== existing.stage
          ? { oldStage: existing.stageName, newStage: updates.stageName }
          : {}),
      },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Deal updated', { dealId, workspaceId: ctx.workspaceId });
  },

  async closeDeal(
    ctx: AuthContext,
    dealId: string,
    input: CloseDealInput,
  ): Promise<void> {
    const existing = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    if (existing.status !== 'open') {
      throw new ConflictError('Deal is already closed');
    }

    const stagesRecord = await stagesRepository.get(ctx.workspaceId);
    const terminalStage = stagesRecord.stages.find(
      (s) => s.isTerminal && s.terminalType === input.result,
    );
    if (!terminalStage) {
      throw new NotFoundError('Terminal stage not found');
    }

    const now = new Date().toISOString();
    await dealRepository.update(ctx.workspaceId, dealId, {
      status: input.result === 'won' ? 'won' : 'lost',
      stage: terminalStage.id,
      stageName: terminalStage.name,
      wonLostReason: input.reason,
      wonLostAt: now,
      stageEnteredAt: now,
      daysInStage: 0,
      updatedAt: now,
    });

    await activityRepository.create({
      activityId: `act_${ulid()}`,
      dealId,
      workspaceId: ctx.workspaceId,
      type: 'status_changed',
      title: `Deal marked as ${input.result}${input.reason ? `: ${input.reason}` : ''}`,
      metadata: { result: input.result, reason: input.reason },
      userId: ctx.userId,
      userName: undefined,
      createdAt: now,
    });

    publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
      type: REALTIME_EVENTS.DEAL_UPDATED,
      dealId,
      workspaceId: ctx.workspaceId,
      changes: {
        status: input.result === 'won' ? 'won' : 'lost',
        stage: terminalStage.id,
        stageName: terminalStage.name,
      },
    }).catch((err) => logger.warn('Failed to publish deal close realtime event', { err, dealId }));

    notifySlack({
      workspaceId: ctx.workspaceId,
      event: input.result === 'won' ? 'deal_won' : 'deal_lost',
      dealName: existing.name,
      contactName: existing.contactName,
      value: existing.value,
      extra: input.reason ? { Reason: input.reason } : undefined,
    }).catch((err) => logger.warn('Failed to send Slack deal close notification', { err, dealId }));

    // Dispatch in-app/email/push notifications to all workspace members
    membershipRepository.listByWorkspace(ctx.workspaceId).then((members) => {
      const valueFmt = existing.value ? ` ($${(existing.value / 100).toLocaleString()})` : '';
      dispatchNotification({
        type: input.result === 'won' ? 'proposal_signed' : 'deal_slipping',
        workspaceId: ctx.workspaceId,
        recipientUserIds: members.map((m) => m.userId),
        title: input.result === 'won'
          ? `Deal won: ${existing.name}${valueFmt}`
          : `Deal lost: ${existing.name}`,
        body: input.reason ?? `${existing.name} has been marked as ${input.result}.`,
        linkUrl: `/deals/${dealId}`,
        metadata: { dealId, result: input.result },
        idempotencyKey: `deal_close:${dealId}:${input.result}`,
      }).catch((err) => logger.warn('Failed to dispatch deal close notification', { err, dealId }));
    }).catch((err) => logger.warn('Failed to list members for deal close notification', { err, dealId }));

    auditLog(ctx, {
      eventType: 'deal.updated',
      entityType: 'deal',
      entityId: dealId,
      metadata: { dealName: existing.name, result: input.result, reason: input.reason, value: existing.value },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Deal closed', { dealId, result: input.result, workspaceId: ctx.workspaceId });
  },

  async deleteDeal(ctx: AuthContext, dealId: string): Promise<void> {
    const existing = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    await dealRepository.softDelete(ctx.workspaceId, dealId);

    publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
      type: REALTIME_EVENTS.DEAL_DELETED,
      dealId,
      workspaceId: ctx.workspaceId,
    }).catch((err) => logger.warn('Failed to publish deal.deleted realtime event', { err, dealId }));

    auditLog(ctx, {
      eventType: 'deal.deleted',
      entityType: 'deal',
      entityId: dealId,
      metadata: { dealName: existing.name, value: existing.value },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Deal soft-deleted', { dealId, workspaceId: ctx.workspaceId });
  },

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

  // ─── Pipeline Stages ───

  async getStages(ctx: AuthContext): Promise<PipelineStage[]> {
    const record = await stagesRepository.get(ctx.workspaceId);
    return record.stages;
  },

  async createStage(ctx: AuthContext, input: CreateStageInput): Promise<PipelineStage> {
    if (ctx.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can manage stages');
    }

    const record = await stagesRepository.get(ctx.workspaceId);
    if (record.stages.length >= 10) {
      throw new ConflictError('Maximum 10 stages allowed');
    }

    const nameLower = input.name.toLowerCase();
    if (record.stages.some((s) => s.name.toLowerCase() === nameLower)) {
      throw new ConflictError('Stage name already exists');
    }

    // Insert before terminal stages
    const terminalIndex = record.stages.findIndex((s) => s.isTerminal);
    const newOrder = terminalIndex >= 0 ? record.stages[terminalIndex].order : record.stages.length + 1;

    const newStage: PipelineStage = {
      id: `stg_${ulid()}`,
      name: input.name,
      color: input.color ?? '#94a3b8',
      order: newOrder,
      isTerminal: false,
      terminalType: null,
    };

    // Shift terminal stages
    const updatedStages = [...record.stages];
    for (const s of updatedStages) {
      if (s.order >= newOrder) {
        s.order += 1;
      }
    }
    updatedStages.push(newStage);
    updatedStages.sort((a, b) => a.order - b.order);

    await stagesRepository.save(ctx.workspaceId, updatedStages);

    auditLog(ctx, {
      eventType: 'stage.created',
      entityType: 'stage',
      entityId: newStage.id,
      metadata: { stageName: input.name },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Stage created', { stageId: newStage.id, workspaceId: ctx.workspaceId });
    return newStage;
  },

  async updateStage(
    ctx: AuthContext,
    stageId: string,
    input: UpdateStageInput,
  ): Promise<void> {
    if (ctx.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can manage stages');
    }

    const record = await stagesRepository.get(ctx.workspaceId);
    const stage = record.stages.find((s) => s.id === stageId);
    if (!stage) {
      throw new NotFoundError('Stage not found');
    }

    if (input.name) {
      const nameLower = input.name.toLowerCase();
      if (record.stages.some((s) => s.id !== stageId && s.name.toLowerCase() === nameLower)) {
        throw new ConflictError('Stage name already exists');
      }
      stage.name = input.name;
    }

    if (input.color) {
      stage.color = input.color;
    }

    await stagesRepository.save(ctx.workspaceId, record.stages);
    logger.info('Stage updated', { stageId, workspaceId: ctx.workspaceId });
  },

  async deleteStage(ctx: AuthContext, stageId: string): Promise<void> {
    if (ctx.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can manage stages');
    }

    const record = await stagesRepository.get(ctx.workspaceId);
    const stage = record.stages.find((s) => s.id === stageId);
    if (!stage) {
      throw new NotFoundError('Stage not found');
    }

    if (stage.isTerminal) {
      throw new AuthorizationError('Terminal stages cannot be deleted');
    }

    const updatedStages = record.stages.filter((s) => s.id !== stageId);
    // Re-order
    updatedStages.sort((a, b) => a.order - b.order);
    updatedStages.forEach((s, i) => {
      s.order = i + 1;
    });

    await stagesRepository.save(ctx.workspaceId, updatedStages);

    auditLog(ctx, {
      eventType: 'stage.deleted',
      entityType: 'stage',
      entityId: stageId,
      metadata: { stageName: stage.name },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Stage deleted', { stageId, workspaceId: ctx.workspaceId });
  },

  // ─── AI / Provenance ───

  async markNotDeal(
    ctx: AuthContext,
    dealId: string,
    reason?: string,
  ): Promise<void> {
    const existing = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const now = new Date().toISOString();
    await dealRepository.update(ctx.workspaceId, dealId, {
      userArchived: true,
      updatedAt: now,
    });

    await activityRepository.create({
      activityId: `act_${ulid()}`,
      dealId,
      workspaceId: ctx.workspaceId,
      type: 'status_changed',
      title: `Deal marked as "not a deal"${reason ? `: ${reason}` : ''}`,
      metadata: { reason, source: 'user_feedback' },
      userId: ctx.userId,
      createdAt: now,
    });

    logger.info('Deal marked not-a-deal', { dealId, workspaceId: ctx.workspaceId });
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

  async reorderStages(ctx: AuthContext, stageIds: string[]): Promise<PipelineStage[]> {
    if (ctx.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can manage stages');
    }

    const record = await stagesRepository.get(ctx.workspaceId);

    // Validate all IDs exist
    for (const id of stageIds) {
      if (!record.stages.some((s) => s.id === id)) {
        throw new NotFoundError(`Stage ${id} not found`);
      }
    }

    // Ensure terminal stages are last
    const reordered = stageIds.map((id) => record.stages.find((s) => s.id === id)!);
    const nonTerminal = reordered.filter((s) => !s.isTerminal);
    const terminal = reordered.filter((s) => s.isTerminal);
    const final = [...nonTerminal, ...terminal];
    final.forEach((s, i) => {
      s.order = i + 1;
    });

    await stagesRepository.save(ctx.workspaceId, final);
    logger.info('Stages reordered', { workspaceId: ctx.workspaceId });
    return final;
  },
};
