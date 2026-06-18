import { logger } from '@/lib/logger';
import { NotFoundError } from '@/lib/errors';
import { proposalRepository } from './proposal.repository';
import type { ProposalRecord } from './proposal.types';
import type { UpdateSectionInput } from './proposal.schemas';
import type { AuthCtx } from './proposal.helpers';

export const proposalSectionsService = {
  // ─── Update Section Content ───

  async updateSection(
    ctx: AuthCtx,
    proposalId: string,
    sectionId: string,
    input: UpdateSectionInput,
  ): Promise<ProposalRecord> {
    const existing = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!existing) {
      throw new NotFoundError('Proposal not found');
    }

    const section = existing.sections.find((s) => s.id === sectionId);
    if (!section) {
      throw new NotFoundError('Section not found');
    }

    const now = new Date().toISOString();

    // S12.12: Save version snapshot before overwriting (fire-and-forget)
    proposalRepository.createVersionSnapshot(
      ctx.workspaceId,
      proposalId,
      sectionId,
      section.content,
      section.title,
      ctx.userId,
    ).catch((err: unknown) => { logger.warn('Failed to create version snapshot', { err, proposalId, sectionId }); });

    await proposalRepository.updateSection(
      ctx.workspaceId,
      existing.SK,
      sectionId,
      { content: input.content, title: input.title },
      now,
    );

    const updated = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!updated) throw new Error('Proposal not found after section update');
    return updated;
  },
};
