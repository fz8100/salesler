import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError, ValidationError, TierLimitError } from '@/lib/errors';
import { getEffectiveLimit } from '@/constants';
import type { Tier } from '@/constants';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { auditLog } from '@/features/audit/audit.service';
import { onboardingAnalyticsService } from '@/features/onboarding/analytics.service';
import { dealRepository } from './deal.repository';
import { activityRepository } from './activity.repository';
import { stagesRepository } from './stages.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { DealRecord } from './deal.types';
import type { CreateDealInput, UpdateDealInput } from './deal.schemas';
import { buildSearchField } from './deal.helpers';

export const dealCrudService = {
  async createDeal(ctx: AuthContext, input: CreateDealInput): Promise<DealRecord> {
    // Enforce active deal limit (Free: 100, Solo/Team: unlimited)
    const dealLimit = getEffectiveLimit(ctx.tier as Tier, 'active_deals');
    if (dealLimit !== null) {
      const activeCount = await dealRepository.countActive(ctx.workspaceId);
      if (activeCount >= dealLimit) {
        throw new TierLimitError(
          `Your ${ctx.tier} plan allows ${dealLimit} active deals. Upgrade to create more.`,
        );
      }
    }

    const dealId = `dl_${ulid()}`;
    const now = new Date().toISOString();

    // Validate / default stage
    const stagesRecord = await stagesRepository.get(ctx.workspaceId);
    let stage: typeof stagesRecord.stages[number] | undefined;
    if (input.stage) {
      stage = stagesRecord.stages.find((s) => s.id === input.stage);
      if (!stage) {
        throw new NotFoundError('Pipeline stage not found');
      }
    } else {
      // Default to first non-terminal stage
      stage = stagesRecord.stages
        .filter((s) => !s.isTerminal)
        .sort((a, b) => a.order - b.order)[0];
      if (!stage) {
        throw new NotFoundError('No available pipeline stages');
      }
    }

    // If contactEmail is provided and contactId is not, look up existing contact
    let resolvedContactId = input.contactId;
    let resolvedContactName = input.contactName;
    if (!resolvedContactId && input.contactEmail) {
      const { contactRepository } = await import('@/features/contacts/contact.repository');
      const existing = await contactRepository.findByEmail(ctx.workspaceId, input.contactEmail);
      if (existing) {
        resolvedContactId = existing.contactId;
        resolvedContactName = resolvedContactName || existing.displayName;
      }
    }

    const deal: DealRecord = {
      dealId,
      workspaceId: ctx.workspaceId,
      name: input.name,
      value: input.value ?? 0,
      stage: stage.id,
      stageName: stage.name,
      contactId: resolvedContactId,
      contactName: resolvedContactName,
      companyId: input.companyId,
      companyName: input.companyName,
      closeDate: input.closeDate,
      notes: input.notes,
      tags: input.tags ?? [],
      source: input.source ?? 'manual',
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
    }).catch((err: unknown) => { logger.warn('Failed to publish deal.created realtime event', { err, dealId }); });

    auditLog(ctx, {
      eventType: 'deal.created',
      entityType: 'deal',
      entityId: dealId,
      metadata: { dealName: input.name, value: input.value, source: input.source ?? 'manual' },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    // Fix 5.7: Track aha moment (fire-and-forget)
    onboardingAnalyticsService
      .recordAhaMoment(ctx.userId, 'first_deal_created', { dealId })
      .catch((err: unknown) => { logger.warn('Failed to record aha moment', { err }); });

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
    }).catch((err: unknown) => { logger.warn('Failed to publish deal update realtime event', { err, dealId }); });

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
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Deal updated', { dealId, workspaceId: ctx.workspaceId });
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
    }).catch((err: unknown) => { logger.warn('Failed to publish deal.deleted realtime event', { err, dealId }); });

    auditLog(ctx, {
      eventType: 'deal.deleted',
      entityType: 'deal',
      entityId: dealId,
      metadata: { dealName: existing.name, value: existing.value },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Deal soft-deleted', { dealId, workspaceId: ctx.workspaceId });
  },
};
