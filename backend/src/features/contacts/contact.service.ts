import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { NotFoundError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';
import { contactRepository } from './contact.repository';
import { companyRepository } from './company.repository';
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

export const contactService = {
  // ─── Contacts (People) ───

  async createContact(
    ctx: AuthContext,
    input: CreateContactInput,
  ): Promise<ContactRecord> {
    const contactId = `ct_${ulid()}`;
    const now = new Date().toISOString();
    const displayName = [input.firstName, input.lastName].filter(Boolean).join(' ');

    const contact: ContactRecord = {
      contactId,
      workspaceId: ctx.workspaceId,
      type: 'person',
      email: input.email,
      firstName: input.firstName,
      lastName: input.lastName ?? '',
      displayName,
      title: input.title,
      phone: input.phone,
      companyId: input.companyId,
      companyName: input.companyName,
      tags: input.tags ?? [],
      notes: input.notes,
      source: 'manual',
      _search: buildSearchField([
        input.firstName,
        input.lastName,
        input.email,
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
      metadata: { contactName: displayName, source: 'manual' },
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

  // ─── Companies ───

  async createCompany(
    ctx: AuthContext,
    input: CreateCompanyInput,
  ): Promise<CompanyRecord> {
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
