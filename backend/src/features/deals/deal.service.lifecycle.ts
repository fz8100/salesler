import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError, ConflictError, ValidationError } from '@/lib/errors';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { auditLog } from '@/features/audit/audit.service';
import { notifySlack } from '@/features/slack/slack.notify';
import { dispatchNotification } from '@/features/notifications/notification.dispatcher';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { dealRepository } from './deal.repository';
import { activityRepository } from './activity.repository';
import { stagesRepository } from './stages.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { DealRecord, PipelineStage } from './deal.types';
import type {
  CloseDealInput,
  BulkUpdateInput,
  BulkDeleteInput,
} from './deal.schemas';
import { buildSearchField } from './deal.helpers';

export const dealLifecycleService = {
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
    }).catch((err: unknown) => { logger.warn('Failed to publish deal close realtime event', { err, dealId }); });

    notifySlack({
      workspaceId: ctx.workspaceId,
      event: input.result === 'won' ? 'deal_won' : 'deal_lost',
      dealName: existing.name,
      contactName: existing.contactName,
      value: existing.value,
      extra: input.reason ? { Reason: input.reason } : undefined,
    }).catch((err: unknown) => { logger.warn('Failed to send Slack deal close notification', { err, dealId }); });

    // Dispatch in-app/email/push notifications to all workspace members
    membershipRepository.listByWorkspace(ctx.workspaceId).then((members) => {
      const valueFmt = existing.value ? ` ($${(existing.value / 100).toLocaleString()})` : '';
      // S19.15: Use deal_won / deal_lost notification types
      dispatchNotification({
        type: input.result === 'won' ? 'deal_won' : 'deal_lost',
        workspaceId: ctx.workspaceId,
        recipientUserIds: members.map((m) => m.userId),
        title: input.result === 'won'
          ? `Deal won: ${existing.name}${valueFmt}`
          : `Deal lost: ${existing.name}`,
        body: input.reason ?? `${existing.name} has been marked as ${input.result}.`,
        linkUrl: `/deals/${dealId}`,
        metadata: { dealId, result: input.result },
        idempotencyKey: `deal_close:${dealId}:${input.result}`,
      }).catch((err: unknown) => { logger.warn('Failed to dispatch deal close notification', { err, dealId }); });
    }).catch((err: unknown) => { logger.warn('Failed to list members for deal close notification', { err, dealId }); });

    auditLog(ctx, {
      eventType: 'deal.updated',
      entityType: 'deal',
      entityId: dealId,
      metadata: { dealName: existing.name, result: input.result, reason: input.reason, value: existing.value },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Deal closed', { dealId, result: input.result, workspaceId: ctx.workspaceId });
  },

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

  async snoozeDeal(ctx: AuthContext, dealId: string, until: string): Promise<void> {
    const existing = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const now = new Date().toISOString();
    await dealRepository.update(ctx.workspaceId, dealId, {
      snoozedUntil: until,
      updatedAt: now,
    });

    await activityRepository.create({
      activityId: `act_${ulid()}`,
      dealId,
      workspaceId: ctx.workspaceId,
      type: 'status_changed',
      title: `Deal snoozed until ${new Date(until).toLocaleDateString()}`,
      metadata: { snoozedUntil: until },
      userId: ctx.userId,
      userName: undefined,
      createdAt: now,
    });

    logger.info('Deal snoozed', { dealId, until, workspaceId: ctx.workspaceId });
  },

  async unsnoozeDeal(ctx: AuthContext, dealId: string): Promise<void> {
    const existing = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const now = new Date().toISOString();
    await dealRepository.update(ctx.workspaceId, dealId, {
      snoozedUntil: '',
      updatedAt: now,
    });

    logger.info('Deal unsnoozed', { dealId, workspaceId: ctx.workspaceId });
  },

  async duplicateDeal(ctx: AuthContext, dealId: string): Promise<DealRecord> {
    const existing = await dealRepository.getById(ctx.workspaceId, dealId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const newDealId = `dl_${ulid()}`;
    const now = new Date().toISOString();

    const duplicate: DealRecord = {
      ...existing,
      dealId: newDealId,
      name: `${existing.name} (copy)`,
      status: 'open',
      wonLostReason: undefined,
      wonLostAt: undefined,
      snoozedUntil: undefined,
      source: 'manual',
      sourceEmailId: undefined,
      sourceClassifierConfidence: undefined,
      aiSuggestedStage: undefined,
      userArchived: undefined,
      deletedAt: undefined,
      daysInStage: 0,
      stageEnteredAt: now,
      _search: buildSearchField([`${existing.name} (copy)`, existing.contactName, existing.companyName]),
      lastActivityAt: undefined,
      createdAt: now,
      updatedAt: now,
    };

    await dealRepository.create(duplicate);

    await activityRepository.create({
      activityId: `act_${ulid()}`,
      dealId: newDealId,
      workspaceId: ctx.workspaceId,
      type: 'created',
      title: `Deal duplicated from "${existing.name}"`,
      metadata: { originalDealId: dealId },
      userId: ctx.userId,
      userName: undefined,
      createdAt: now,
    });

    publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
      type: REALTIME_EVENTS.DEAL_CREATED,
      dealId: newDealId,
      workspaceId: ctx.workspaceId,
      deal: {
        dealId: newDealId,
        name: duplicate.name,
        value: duplicate.value,
        stage: duplicate.stage,
        stageName: duplicate.stageName,
        status: duplicate.status,
      },
    }).catch((err: unknown) => { logger.warn('Failed to publish deal.created realtime event', { err, dealId: newDealId }); });

    logger.info('Deal duplicated', { originalDealId: dealId, newDealId, workspaceId: ctx.workspaceId });
    return duplicate;
  },

  async bulkUpdate(ctx: AuthContext, input: BulkUpdateInput): Promise<{ updated: number }> {
    let updated = 0;
    const now = new Date().toISOString();

    // Validate stage if provided
    let newStage: PipelineStage | undefined;
    if (input.updates.stage) {
      const stagesRecord = await stagesRepository.get(ctx.workspaceId);
      newStage = stagesRecord.stages.find((s) => s.id === input.updates.stage);
      if (!newStage) {
        throw new NotFoundError('Pipeline stage not found');
      }
      if (newStage.isTerminal) {
        throw new ValidationError('Cannot bulk-move deals to a terminal stage. Use close deal instead.');
      }
    }

    for (const dealId of input.dealIds) {
      const deal = await dealRepository.getById(ctx.workspaceId, dealId);
      if (!deal || deal.deletedAt) continue;

      const updates: Record<string, unknown> = { updatedAt: now };

      if (newStage && newStage.id !== deal.stage) {
        updates.stage = newStage.id;
        updates.stageName = newStage.name;
        updates.stageEnteredAt = now;
        updates.daysInStage = 0;
      }
      if (input.updates.ownerId !== undefined) {
        updates.ownerId = input.updates.ownerId;
        updates.ownerName = input.updates.ownerName;
      }
      if (input.updates.tags) {
        updates.tags = input.updates.tags;
      }

      await dealRepository.update(ctx.workspaceId, dealId, updates as Parameters<typeof dealRepository.update>[2]);
      updated++;
    }

    logger.info('Bulk update complete', { count: updated, workspaceId: ctx.workspaceId });
    return { updated };
  },

  async bulkDelete(ctx: AuthContext, input: BulkDeleteInput): Promise<{ deleted: number }> {
    let deleted = 0;

    for (const dealId of input.dealIds) {
      const deal = await dealRepository.getById(ctx.workspaceId, dealId);
      if (!deal || deal.deletedAt) continue;

      await dealRepository.softDelete(ctx.workspaceId, dealId);
      deleted++;
    }

    publishRealtimeEvent([`workspace:${ctx.workspaceId}`], {
      type: REALTIME_EVENTS.DEAL_UPDATED,
      workspaceId: ctx.workspaceId,
      bulk: true,
      dealIds: input.dealIds,
    }).catch((err: unknown) => { logger.warn('Failed to publish bulk delete realtime event', { err }); });

    logger.info('Bulk delete complete', { count: deleted, workspaceId: ctx.workspaceId });
    return { deleted };
  },
};
