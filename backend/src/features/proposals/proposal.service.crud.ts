import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError } from '@/lib/errors';
import { publishEvent } from '@/lib/eventbridge';
import { auditLog } from '@/features/audit/audit.service';
import type { AuthContext } from '@/features/auth/auth.types';
import { proposalRepository } from './proposal.repository';
import { proposalAnalyticsRepository } from './proposalAnalytics.repository';
import { quotaService } from '@/features/ai/quota.service';
import { proposalTemplateRepository } from './proposalTemplate.repository';
import type { ProposalRecord } from './proposal.types';
import type { GenerateProposalInput, UpdateProposalInput, CreateFromTemplateInput } from './proposal.schemas';
import type { AuthCtx } from './proposal.helpers';

function buildSearchField(parts: (string | undefined)[]): string {
  return parts
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export const proposalCrudService = {
  // ─── Create and Kick Off AI Generation ───

  async createAndGenerate(
    ctx: AuthCtx,
    input: GenerateProposalInput,
  ): Promise<ProposalRecord> {
    const { workspaceId } = ctx;

    // Atomically check quota and increment in one operation (prevents TOCTOU race)
    await quotaService.checkAndIncrementProposalQuota(workspaceId);

    const proposalId = `prop_${ulid()}`;
    const now = new Date().toISOString();

    const proposal: ProposalRecord = {
      proposalId,
      workspaceId,
      title: input.title,
      template: input.template,
      status: 'generating',
      tone: input.tone,
      brief: input.brief,
      contactId: input.contactId,
      contactName: input.contactName,
      contactEmail: input.contactEmail,
      dealId: input.dealId,
      dealName: input.dealName,
      sections: [],
      pricing: input.pricing,
      viewCount: 0,
      _search: buildSearchField([
        input.title,
        input.contactName,
        input.dealName,
        input.brief?.slice(0, 200),
      ]),
      createdAt: now,
      updatedAt: now,
    };

    await proposalRepository.create(proposal);

    // Publish EventBridge event to trigger ai-worker generation
    // publishEvent derives Source as 'app.proposal' from the detailType prefix
    await publishEvent('proposal.generate', {
      workspaceId,
      proposalId,
    });

    auditLog(ctx as unknown as AuthContext, {
      eventType: 'proposal.created',
      entityType: 'proposal',
      entityId: proposalId,
      metadata: { proposalTitle: input.title, source: 'ai' },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Proposal created, generation queued', { proposalId, workspaceId });
    return proposal;
  },

  // ─── Get Single Proposal ───

  async getProposal(ctx: AuthCtx, proposalId: string): Promise<ProposalRecord> {
    const proposal = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!proposal) {
      throw new NotFoundError('Proposal not found');
    }
    return proposal;
  },

  // ─── List Proposals ───

  async listProposals(
    ctx: AuthCtx,
    opts: {
      status?: string;
      search?: string;
      sort?: string;
      limit?: number;
      cursor?: string;
    },
  ): Promise<{ proposals: ProposalRecord[]; cursor?: string }> {
    const result = await proposalRepository.list(ctx.workspaceId, opts);
    return { proposals: result.items, cursor: result.cursor };
  },

  // ─── Update Proposal Metadata ───

  async updateProposal(
    ctx: AuthCtx,
    proposalId: string,
    input: UpdateProposalInput,
  ): Promise<ProposalRecord> {
    const existing = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!existing) {
      throw new NotFoundError('Proposal not found');
    }

    const now = new Date().toISOString();

    await proposalRepository.update(ctx.workspaceId, existing.SK, {
      ...input,
      updatedAt: now,
    });

    // Return updated record
    const updated = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!updated) throw new Error('Proposal not found after update');
    return updated;
  },

  // ─── Delete Proposal ───

  async deleteProposal(ctx: AuthCtx, proposalId: string): Promise<void> {
    const proposal = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!proposal) {
      throw new NotFoundError('Proposal not found');
    }

    await proposalRepository.delete(ctx.workspaceId, proposal.SK);

    auditLog(ctx as unknown as AuthContext, {
      eventType: 'proposal.deleted',
      entityType: 'proposal',
      entityId: proposalId,
      metadata: { proposalTitle: proposal.title },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Proposal deleted', { proposalId, workspaceId: ctx.workspaceId });
  },

  // ─── Create from Template ───

  async createFromTemplate(
    ctx: AuthCtx,
    input: CreateFromTemplateInput,
  ): Promise<ProposalRecord> {
    const { workspaceId } = ctx;

    // Fetch the template
    const template = await proposalTemplateRepository.getById(workspaceId, input.templateId);
    if (!template) {
      throw new NotFoundError('Template not found');
    }

    // Clone sections with new IDs and smart pre-fill placeholders
    const sections = template.sections.map((s) => ({
      id: `sec_${ulid()}`,
      type: s.type,
      title: s.title,
      content: s.content
        .replace(/\[Client Company\]/g, input.contactName || '')
        .replace(/\[Client Contact\]/g, input.contactName || input.contactEmail || '')
        .replace(/\[Project Name\]/g, input.title),
      order: s.order,
    }));

    const proposalId = `prop_${ulid()}`;
    const now = new Date().toISOString();

    const proposal: ProposalRecord = {
      proposalId,
      workspaceId,
      title: input.title,
      template: template.baseTemplate,
      status: 'draft',
      tone: input.tone,
      contactId: input.contactId,
      contactName: input.contactName,
      contactEmail: input.contactEmail,
      dealId: input.dealId,
      dealName: input.dealName,
      sections,
      pricing: input.pricing,
      viewCount: 0,
      _search: buildSearchField([
        input.title,
        input.contactName,
        input.dealName,
      ]),
      createdAt: now,
      updatedAt: now,
    };

    await proposalRepository.create(proposal);

    // Bump template usage count (fire-and-forget)
    proposalTemplateRepository
      .incrementUsageCount(workspaceId, input.templateId)
      .catch((err: unknown) => { logger.warn('Failed to increment template usage count', { workspaceId, templateId: input.templateId }, err); });

    logger.info('Proposal created from template', { proposalId, workspaceId, templateId: input.templateId });
    return proposal;
  },

  // ─── Duplicate Proposal ───

  async duplicateProposal(ctx: AuthCtx, proposalId: string): Promise<ProposalRecord> {
    const original = await proposalRepository.getById(ctx.workspaceId, proposalId);
    if (!original) {
      throw new NotFoundError('Proposal not found');
    }

    // Duplicating is not AI generation — no quota check needed

    const newProposalId = `prop_${ulid()}`;
    const now = new Date().toISOString();

    // Generate new IDs for each section so the duplicate has fully independent sections
    const sections = original.sections.map((s) => ({
      ...s,
      id: `sec_${ulid()}`,
    }));

    const duplicate: ProposalRecord = {
      proposalId: newProposalId,
      workspaceId: original.workspaceId,
      title: `Copy of ${original.title}`,
      template: original.template,
      status: 'draft',
      tone: original.tone,
      brief: original.brief,
      contactId: original.contactId,
      contactName: original.contactName,
      contactEmail: original.contactEmail,
      dealId: original.dealId,
      dealName: original.dealName,
      sections,
      pricing: original.pricing ? { ...original.pricing, lineItems: original.pricing.lineItems.map((li) => ({ ...li })) } : original.pricing,
      viewCount: 0,
      _search: buildSearchField([
        `Copy of ${original.title}`,
        original.contactName,
        original.dealName,
      ]),
      createdAt: now,
      updatedAt: now,
    };

    await proposalRepository.create(duplicate);

    logger.info('Proposal duplicated', {
      originalId: proposalId,
      newId: newProposalId,
      workspaceId: ctx.workspaceId,
    });

    return duplicate;
  },

  // ─── Stats ───

  async getStats(ctx: AuthCtx): Promise<{
    total: number;
    draft: number;
    sent: number;
    viewed: number;
    accepted: number;
    rejected: number;
    totalValueCents: number;
  }> {
    return proposalAnalyticsRepository.getStats(ctx.workspaceId);
  },
};
