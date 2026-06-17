import { NotFoundError } from '@/lib/errors';
import { proposalRepository } from './proposal.repository';
import { proposalEditService } from '@/features/ai/proposalEdit.service';
import type { AiEditSectionInput } from './proposal.schemas';
import type { AuthCtx } from './proposal.helpers';

export const proposalAiService = {
  // ─── AI Edit Section ───

  async aiEditSection(
    ctx: AuthCtx,
    proposalId: string,
    input: AiEditSectionInput,
  ): Promise<{ content: string }> {
    const proposal = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!proposal) {
      throw new NotFoundError('Proposal not found');
    }

    const section = proposal.sections.find((s) => s.id === input.sectionId);
    if (!section) {
      throw new NotFoundError('Section not found');
    }

    const newContent = await proposalEditService.refineSectionWithAI(
      ctx.workspaceId,
      proposalId,
      input.sectionId,
      section.content,
      input.prompt,
    );

    return { content: newContent };
  },

  // ─── Suggest Title ───

  async suggestTitle(
    ctx: AuthCtx,
    opts: { dealId?: string; contactName?: string; brief?: string },
  ): Promise<{ titles: string[]; suggestions: string[] }> {
    const titles = await proposalEditService.suggestTitle(ctx.workspaceId, opts);
    return { titles, suggestions: titles };
  },
};
