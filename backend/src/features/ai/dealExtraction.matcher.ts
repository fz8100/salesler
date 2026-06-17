import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import {
  PERSONAL_DOMAINS,
} from './classification.prompts';
import { contactRepository } from '@/features/contacts/contact.repository';
import { companyRepository } from '@/features/contacts/company.repository';
import type { ContactRecord, CompanyRecord } from '@/features/contacts/contact.types';

// Guess company name from domain: "acme-corp.com" -> "Acme Corp"
export function domainToCompanyName(domain: string): string {
  const base = domain.split('.')[0] ?? domain;
  return base
    .replace(/-/g, ' ')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export async function findOrCreateContact(
  workspaceId: string,
  contactEmail: string,
  firstName: string,
  lastName: string,
  title?: string | null,
  companyId?: string,
  companyName?: string,
): Promise<ContactRecord> {
  const normalizedEmail = contactEmail.toLowerCase().trim();

  // Dedup by email within workspace
  const existing = await contactRepository.findByEmail(workspaceId, normalizedEmail);
  if (existing) {
    return existing;
  }

  const contactId = `ct_${ulid()}`;
  const now = new Date().toISOString();
  const displayName = [firstName, lastName].filter(Boolean).join(' ') || normalizedEmail;

  const contact: ContactRecord = {
    contactId,
    workspaceId,
    type: 'person',
    email: normalizedEmail,
    firstName: firstName || '',
    lastName: lastName || '',
    displayName,
    title: title ?? undefined,
    companyId,
    companyName,
    tags: [],
    source: 'auto_email',
    _search: [displayName, normalizedEmail, companyName].filter(Boolean).join(' ').toLowerCase(),
    createdAt: now,
    updatedAt: now,
  };

  await contactRepository.create(contact);
  logger.info('Contact auto-created from email', { workspaceId, contactId, email: normalizedEmail });
  return contact;
}

export async function findOrCreateCompany(
  workspaceId: string,
  domain: string,
  suggestedName: string,
): Promise<CompanyRecord | null> {
  const normalizedDomain = domain.toLowerCase().trim();

  // Skip personal email domains
  if (PERSONAL_DOMAINS.has(normalizedDomain)) {
    return null;
  }

  // Dedup by domain within workspace
  const existing = await companyRepository.findByDomain(workspaceId, normalizedDomain);
  if (existing) {
    return existing;
  }

  const companyId = `co_${ulid()}`;
  const now = new Date().toISOString();

  const company: CompanyRecord = {
    companyId,
    workspaceId,
    name: suggestedName,
    domain: normalizedDomain,
    tags: [],
    source: 'auto_email',
    _search: [suggestedName, normalizedDomain].join(' ').toLowerCase(),
    peopleCount: 0,
    dealsCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  await companyRepository.create(company);
  logger.info('Company auto-created from email', { workspaceId, companyId, domain: normalizedDomain });
  return company;
}
