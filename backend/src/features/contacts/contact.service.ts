import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError, ConflictError, TierLimitError } from '@/lib/errors';
import { getEffectiveLimit } from '@/constants';
import type { Tier } from '@/constants';
import { auditLog } from '@/features/audit/audit.service';
import { contactRepository } from './contact.repository';
import { companyRepository } from './company.repository';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { ContactRecord, CompanyRecord } from './contact.types';
import type {
  CreateContactInput,
  UpdateContactInput,
  CreateCompanyInput,
  UpdateCompanyInput,
} from './contact.schemas';

function buildSearchField(parts: (string | undefined)[]): string {
  return parts
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

function extractEmailDomain(email?: string): string | undefined {
  if (!email) return undefined;
  const parts = email.split('@');
  return parts.length === 2 ? parts[1].toLowerCase() : undefined;
}

export const contactService = {
  // ─── Contacts (People) ───

  async createContact(
    ctx: AuthContext,
    input: CreateContactInput,
  ): Promise<ContactRecord> {
    // Enforce contact limit (Free: 1,000, Solo/Team: unlimited)
    const contactLimit = getEffectiveLimit(ctx.tier as Tier, 'total_contacts');
    if (contactLimit !== null) {
      const currentCount = await contactRepository.count(ctx.workspaceId);
      if (currentCount >= contactLimit) {
        throw new TierLimitError(
          `Your ${ctx.tier} plan allows ${contactLimit.toLocaleString()} contacts. Upgrade to add more.`,
        );
      }
    }

    // Enforce email uniqueness within workspace (skip for empty/missing email)
    const emailValue = input.email || '';
    if (emailValue) {
      const existing = await contactRepository.findByEmail(ctx.workspaceId, emailValue);
      if (existing) {
        throw new ConflictError(`A contact with email ${emailValue} already exists`);
      }
    }

    const contactId = `ct_${ulid()}`;
    const now = new Date().toISOString();
    const displayName = [input.firstName, input.lastName].filter(Boolean).join(' ');

    const contact: ContactRecord = {
      contactId,
      workspaceId: ctx.workspaceId,
      type: 'person',
      email: emailValue,
      firstName: input.firstName,
      lastName: input.lastName ?? '',
      displayName,
      title: input.title,
      phone: input.phone,
      companyId: input.companyId,
      companyName: input.companyName,
      tags: input.tags ?? [],
      notes: input.notes,
      source: input.source ?? 'manual',
      emailDomain: extractEmailDomain(emailValue),
      _search: buildSearchField([
        input.firstName,
        input.lastName,
        emailValue,
        input.phone,
        input.companyName,
      ]),
      createdAt: now,
      updatedAt: now,
    };

    await contactRepository.create(contact);
    auditLog(ctx, {
      eventType: 'contact.created',
      entityType: 'contact',
      entityId: contactId,
      metadata: { contactName: displayName, source: input.source ?? 'manual' },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Contact created', { contactId, workspaceId: ctx.workspaceId });
    return contact;
  },

  async getContact(ctx: AuthContext, contactId: string): Promise<ContactRecord> {
    const contact = await contactRepository.getById(ctx.workspaceId, contactId);
    if (!contact || contact.deletedAt) {
      throw new NotFoundError('Contact not found');
    }
    return contact;
  },

  async listContacts(
    ctx: AuthContext,
    opts: { q?: string; cursor?: string; limit?: number },
  ): Promise<{ contacts: ContactRecord[]; cursor?: string }> {
    const result = await contactRepository.list(ctx.workspaceId, {
      search: opts.q,
      cursor: opts.cursor,
      limit: opts.limit,
    });
    return { contacts: result.items, cursor: result.cursor };
  },

  async updateContact(
    ctx: AuthContext,
    contactId: string,
    input: UpdateContactInput,
  ): Promise<void> {
    const existing = await contactRepository.getById(ctx.workspaceId, contactId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Contact not found');
    }

    const firstName = input.firstName ?? existing.firstName;
    const lastName = input.lastName ?? existing.lastName;
    const displayName = [firstName, lastName].filter(Boolean).join(' ');

    await contactRepository.update(ctx.workspaceId, contactId, {
      ...input,
      displayName,
      emailDomain: extractEmailDomain(input.email ?? existing.email),
      _search: buildSearchField([
        firstName,
        lastName,
        input.email ?? existing.email,
        input.phone ?? existing.phone,
        input.companyName ?? existing.companyName,
      ]),
      updatedAt: new Date().toISOString(),
    });

    auditLog(ctx, {
      eventType: 'contact.updated',
      entityType: 'contact',
      entityId: contactId,
      metadata: { contactName: displayName },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Contact updated', { contactId, workspaceId: ctx.workspaceId });
  },

  async deleteContact(ctx: AuthContext, contactId: string): Promise<void> {
    const existing = await contactRepository.getById(ctx.workspaceId, contactId);
    if (!existing || existing.deletedAt) {
      throw new NotFoundError('Contact not found');
    }

    await contactRepository.softDelete(ctx.workspaceId, contactId);

    auditLog(ctx, {
      eventType: 'contact.deleted',
      entityType: 'contact',
      entityId: contactId,
      metadata: { contactName: existing.displayName },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Contact soft-deleted', { contactId, workspaceId: ctx.workspaceId });
  },

  async exportContactsCsv(ctx: AuthContext): Promise<string> {
    const { items } = await contactRepository.list(ctx.workspaceId, { limit: 5000 });
    const headers = ['Name', 'Email', 'Phone', 'Title', 'Company', 'Tags', 'Created'];
    const rows = items.map((c) => [
      c.displayName,
      c.email ?? '',
      c.phone ?? '',
      c.title ?? '',
      c.companyName ?? '',
      (c.tags ?? []).join('; '),
      c.createdAt,
    ]);
    const escape = (val: string) => {
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };
    const csv = [headers.join(','), ...rows.map((row) => row.map(escape).join(','))].join('\n');
    return csv;
  },

  async bulkDeleteContacts(ctx: AuthContext, contactIds: string[]): Promise<{ deleted: number }> {
    let deleted = 0;
    for (const contactId of contactIds.slice(0, 50)) {
      const existing = await contactRepository.getById(ctx.workspaceId, contactId);
      if (existing && !existing.deletedAt) {
        await contactRepository.softDelete(ctx.workspaceId, contactId);
        deleted++;
      }
    }
    auditLog(ctx, {
      eventType: 'contact.bulk_deleted',
      entityType: 'contact',
      entityId: contactIds[0],
      metadata: { count: deleted },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));
    logger.info('Contacts bulk-deleted', { count: deleted, workspaceId: ctx.workspaceId });
    return { deleted };
  },

  // ─── Contact Sub-Resources ───

  async getContactDeals(ctx: AuthContext, contactId: string) {
    const contact = await contactRepository.getById(ctx.workspaceId, contactId);
    if (!contact || contact.deletedAt) throw new NotFoundError('Contact not found');

    const deals = await dealRepository.listByContact(ctx.workspaceId, contactId);
    return deals;
  },

  async getContactActivity(ctx: AuthContext, contactId: string, limit = 20) {
    const contact = await contactRepository.getById(ctx.workspaceId, contactId);
    if (!contact || contact.deletedAt) throw new NotFoundError('Contact not found');

    // Get deals for this contact, then aggregate their activities
    const deals = await dealRepository.listByContact(ctx.workspaceId, contactId);
    if (deals.length === 0) return [];

    const allActivities = await Promise.all(
      deals.slice(0, 10).map(async (deal) => {
        const { items } = await activityRepository.listByDeal(ctx.workspaceId, deal.dealId, { limit: 10 });
        return items;
      }),
    );

    // Flatten, sort by createdAt desc, and limit
    return allActivities
      .flat()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  },

  async getContactProposals(ctx: AuthContext, contactId: string) {
    const contact = await contactRepository.getById(ctx.workspaceId, contactId);
    if (!contact || contact.deletedAt) throw new NotFoundError('Contact not found');

    // Get deals for this contact, then find proposals for those deals
    const deals = await dealRepository.listByContact(ctx.workspaceId, contactId);
    if (deals.length === 0) return [];

    const allProposals = await Promise.all(
      deals.map(async (deal) => {
        const { items } = await proposalRepository.list(ctx.workspaceId, { limit: 50 });
        return items.filter((p) => p.dealId === deal.dealId);
      }),
    );

    return allProposals.flat();
  },

  async addContactNote(ctx: AuthContext, contactId: string, content: string) {
    const contact = await contactRepository.getById(ctx.workspaceId, contactId);
    if (!contact || contact.deletedAt) throw new NotFoundError('Contact not found');

    // Append note to contact's notes field (simple text append with timestamp)
    const timestamp = new Date().toISOString();
    const noteEntry = `[${timestamp}] ${content}`;
    const existingNotes = contact.notes ?? '';
    const updatedNotes = existingNotes ? `${existingNotes}\n\n${noteEntry}` : noteEntry;

    await contactRepository.update(ctx.workspaceId, contactId, {
      notes: updatedNotes,
      updatedAt: timestamp,
    });

    return { content, createdAt: timestamp };
  },

  async updateContactTags(ctx: AuthContext, contactId: string, tags: string[]) {
    const contact = await contactRepository.getById(ctx.workspaceId, contactId);
    if (!contact || contact.deletedAt) throw new NotFoundError('Contact not found');

    await contactRepository.update(ctx.workspaceId, contactId, {
      tags,
      updatedAt: new Date().toISOString(),
    });

    return tags;
  },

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
