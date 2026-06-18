import type { Request, Response, NextFunction } from 'express';
import { ok, noContent } from '@/lib/response';
import { logger } from '@/lib/logger';
import { proposalService } from './proposal.service';
import { quotaService } from '@/features/ai/quota.service';
import { onboardingAnalyticsService } from '@/features/onboarding/analytics.service';
import {
  generateProposalSchema,
  updateProposalSchema,
  updateSectionSchema,
  aiEditSectionSchema,
  sendProposalSchema,
  suggestTitleSchema,
  listProposalsQuerySchema,
  createTemplateSchema,
  createFromTemplateSchema,
} from './proposal.schemas';
import { ulid } from 'ulid';
import { proposalRepository } from './proposal.repository';
import { proposalTemplateRepository } from './proposalTemplate.repository';
import { NotFoundError } from '@/lib/errors';
import type { ProposalTemplateRecord } from './proposal.types';

export const proposalController = {
  // GAP-73: GET /proposals/usage — remaining proposal quota
  async getUsage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const usage = await quotaService.getProposalUsage(req.auth.workspaceId);
      ok(res, usage);
    } catch (err) {
      next(err);
    }
  },

  // POST /proposals/generate
  async generate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = generateProposalSchema.parse(req.body);
      const proposal = await proposalService.createAndGenerate(req.auth, input);
      ok(res, { proposal });
    } catch (err) {
      next(err);
    }
  },

  // GET /proposals
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listProposalsQuerySchema.parse(req.query);
      const result = await proposalService.listProposals(req.auth, {
        status: query.status,
        search: query.search,
        sort: query.sort,
        limit: query.limit,
        cursor: query.cursor,
      });
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // GET /proposals/stats
  async getStats(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const stats = await proposalService.getStats(req.auth);
      ok(res, { stats });
    } catch (err) {
      next(err);
    }
  },

  // POST /proposals/suggest-title
  async suggestTitle(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = suggestTitleSchema.parse(req.body);
      const result = await proposalService.suggestTitle(req.auth, {
        dealId: input.dealId,
        contactName: input.contactName,
        brief: input.brief,
      });
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // GET /proposals/:id
  async getProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const proposal = await proposalService.getProposal(req.auth, req.params.id);
      ok(res, { proposal });
    } catch (err) {
      next(err);
    }
  },

  // PATCH /proposals/:id
  async updateProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateProposalSchema.parse(req.body);
      const proposal = await proposalService.updateProposal(req.auth, req.params.id, input);
      ok(res, { proposal });
    } catch (err) {
      next(err);
    }
  },

  // PATCH /proposals/:id/sections/:sectionId
  async updateSection(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = updateSectionSchema.parse(req.body);
      const proposal = await proposalService.updateSection(
        req.auth,
        req.params.id,
        req.params.sectionId,
        input,
      );
      ok(res, { proposal });
    } catch (err) {
      next(err);
    }
  },

  // POST /proposals/:id/ai-edit
  async aiEditSection(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = aiEditSectionSchema.parse(req.body);
      const result = await proposalService.aiEditSection(req.auth, req.params.id, input);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // POST /proposals/:id/send
  async sendProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = sendProposalSchema.parse(req.body);
      const result = await proposalService.sendProposal(req.auth, req.params.id, input);

      // Fix 5.7: Track aha moment (fire-and-forget)
      onboardingAnalyticsService
        .recordAhaMoment(req.auth.userId, 'first_proposal_sent', { proposalId: req.params.id })
        .catch((err: unknown) => { logger.warn('Failed to record aha moment', { err }); });

      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // POST /proposals/:id/get-link
  async getShareLink(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await proposalService.getShareLink(req.auth, req.params.id);
      ok(res, result);
    } catch (err) {
      next(err);
    }
  },

  // POST /proposals/create-from-template
  async createFromTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createFromTemplateSchema.parse(req.body);
      const proposal = await proposalService.createFromTemplate(req.auth, input);
      ok(res, { proposal });
    } catch (err) {
      next(err);
    }
  },

  // POST /proposals/:id/duplicate
  async duplicateProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const proposal = await proposalService.duplicateProposal(req.auth, req.params.id);
      ok(res, { proposal });
    } catch (err) {
      next(err);
    }
  },

  // DELETE /proposals/:id
  async deleteProposal(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await proposalService.deleteProposal(req.auth, req.params.id);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },

  // S12.03: Proposal template endpoints

  // GET /proposals/templates
  async listTemplates(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const templates = await proposalTemplateRepository.list(req.auth.workspaceId);
      ok(res, { templates });
    } catch (err) {
      next(err);
    }
  },

  // POST /proposals/templates (save existing proposal as template)
  async createTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const input = createTemplateSchema.parse(req.body);
      const proposal = await proposalRepository.getById(req.auth.workspaceId, input.proposalId);
      if (!proposal) throw new NotFoundError('Proposal not found');

      const now = new Date().toISOString();
      const template: ProposalTemplateRecord = {
        templateId: `ptpl_${ulid()}`,
        workspaceId: req.auth.workspaceId,
        name: input.name,
        description: input.description,
        baseTemplate: proposal.template,
        tone: proposal.tone,
        sections: proposal.sections.map((s) => ({
          type: s.type,
          title: s.title,
          content: s.content,
          order: s.order,
        })),
        pricing: proposal.pricing
          ? {
              mode: proposal.pricing.mode,
              lineItems: proposal.pricing.lineItems.map((li) => ({
                description: li.description,
                quantity: li.quantity,
                unitPriceCents: li.unitPriceCents,
                totalCents: li.totalCents,
              })),
              fixedPriceCents: proposal.pricing.fixedPriceCents,
              hourlyRateCents: proposal.pricing.hourlyRateCents,
              estimatedHours: proposal.pricing.estimatedHours,
              taxPercent: proposal.pricing.taxPercent,
              totalCents: proposal.pricing.totalCents,
              notes: proposal.pricing.notes,
            }
          : undefined,
        usageCount: 0,
        createdBy: req.auth.userId,
        createdAt: now,
        updatedAt: now,
      };

      await proposalTemplateRepository.create(template);
      ok(res, { template });
    } catch (err) {
      next(err);
    }
  },

  // GET /proposals/templates/:templateId
  async getTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const template = await proposalTemplateRepository.getById(req.auth.workspaceId, req.params.templateId);
      if (!template) throw new NotFoundError('Template not found');
      ok(res, { template });
    } catch (err) {
      next(err);
    }
  },

  // DELETE /proposals/templates/:templateId
  async deleteTemplate(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const template = await proposalTemplateRepository.getById(req.auth.workspaceId, req.params.templateId);
      if (!template) throw new NotFoundError('Template not found');
      await proposalTemplateRepository.delete(req.auth.workspaceId, req.params.templateId);
      noContent(res);
    } catch (err) {
      next(err);
    }
  },
};
