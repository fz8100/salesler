import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError, AuthorizationError, ConflictError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';
import { stagesRepository } from './stages.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { PipelineStage } from './deal.types';
import type { CreateStageInput, UpdateStageInput } from './deal.schemas';
import { DEFAULT_STAGES } from './deal.types';

export const dealStagesService = {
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
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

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
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Stage deleted', { stageId, workspaceId: ctx.workspaceId });
  },

  async resetStages(ctx: AuthContext): Promise<PipelineStage[]> {
    if (ctx.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can reset stages');
    }

    await stagesRepository.save(ctx.workspaceId, [...DEFAULT_STAGES]);

    auditLog(ctx, {
      eventType: 'stage.reset',
      entityType: 'stage',
      entityId: ctx.workspaceId,
      metadata: {},
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Stages reset to defaults', { workspaceId: ctx.workspaceId });
    return [...DEFAULT_STAGES];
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
    const reordered = stageIds.map((id) => {
      const stage = record.stages.find((s) => s.id === id);
      if (!stage) throw new NotFoundError(`Stage ${id} not found`);
      return stage;
    });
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
