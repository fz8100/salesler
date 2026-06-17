import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError, ConflictError, TierLimitError } from '@/lib/errors';
import { getEffectiveLimit } from '@/constants';
import type { Tier } from '@/constants';
import { companyRepository } from './company.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { CompanyRecord } from './contact.types';
import type {
  CreateCompanyInput,
  UpdateCompanyInput,
} from './contact.schemas';
import { buildSearchField } from './contact.service.contacts';

export const contactService = {
  // ─── Companies ───

  async createCompany(
    ctx: AuthContext,
    input: CreateCompanyInput,
  ): Promise<CompanyRecord> {
    // Enforce company limit (Free: 500, Solo/Team: unlimited)
    const companyLimit = getEffectiveLimit(ctx.tier as Tier, 'companies');
    if (companyLimit !== null) {
      const currentCount = await companyRepository.count(ctx.workspaceId);
      if (currentCount >= companyLimit) {
        throw new TierLimitError(
          `Your ${ctx.tier} plan allows ${companyLimit} companies. Upgrade to add more.`,
        );
      }
    }

    // Enforce domain uniqueness within workspace
    if (input.domain) {
      const existing = await companyRepository.findByDomain(ctx.workspaceId, input.domain);
      if (existing) {
        throw new ConflictError(`A company with domain ${input.domain} already exists`);
      }
    }

    const companyId = `co_${ulid()}`;
    const now = new Date().toISOString();

    const company: CompanyRecord = {
      companyId,
      workspaceId: ctx.workspaceId,
      name: input.name,
      domain: input.domain,
      website: input.website,
      industry: input.industry,
      tags: input.tags ?? [],
      notes: input.notes,
      source: 'manual',
      _search: buildSearchField([input.name, input.domain, input.industry]),
      peopleCount: 0,
      dealsCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    await companyRepository.create(company);
    logger.info('Company created', { companyId, workspaceId: ctx.workspaceId });
    return company;
  },

  async getCompany(ctx: AuthContext, companyId: string): Promise<CompanyRecord> {
    const company = await companyRepository.getById(ctx.workspaceId, companyId);
    if (!company || company.deletedAt) {
      throw new NotFoundError('Company not found');
    }
    return company;
  },

  async listCompanies(
    ctx: AuthContext,
    opts: { q?: string; cursor?: string; limit?: number },
  ): Promise<{ companies: CompanyRecord[]; cursor?: string }> {
    const result = await companyRepository.list(ctx.workspaceId, {
      search: opts.q,
      cursor: opts.cursor,
      limit: opts.limit,
    });
    return { companies: result.items, cursor: result.cursor };
  },

  async updateCompany(
    ctx: AuthContext,
    companyId: string,
    input: UpdateCompanyInput,
  ): Promise<void> {
    const existing = await companyRepository.getById(ctx.workspaceId, companyId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Company not found');
    }

    await companyRepository.update(ctx.workspaceId, companyId, {
      ...input,
      _search: buildSearchField([
        input.name ?? existing.name,
        input.domain ?? existing.domain,
        input.industry ?? existing.industry,
      ]),
      updatedAt: new Date().toISOString(),
    });

    logger.info('Company updated', { companyId, workspaceId: ctx.workspaceId });
  },

  async deleteCompany(ctx: AuthContext, companyId: string): Promise<void> {
    const existing = await companyRepository.getById(ctx.workspaceId, companyId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Company not found');
    }

    await companyRepository.softDelete(ctx.workspaceId, companyId);
    logger.info('Company soft-deleted', { companyId, workspaceId: ctx.workspaceId });
  },
};
