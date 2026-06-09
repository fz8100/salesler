import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { contactRepository } from './contact.repository';
import { companyRepository } from './company.repository';
import type { ContactRecord, CompanyRecord } from './contact.types';

/**
 * Contact auto-creation service (Fix 6.12)
 *
 * Auto-creates contacts (and optionally companies) when new email addresses
 * appear in inbound emails. Called from the email ingestion flow.
 *
 * This extracts the shared auto-creation logic that was previously only
 * available inside dealExtraction.service.ts, making it available to the
 * general email ingestion pipeline.
 */

// Personal email domains — don't auto-create companies for these
const PERSONAL_DOMAINS = new Set([
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com',
  'icloud.com', 'aol.com', 'protonmail.com', 'me.com',
  'live.com', 'msn.com', 'ymail.com', 'mail.com',
]);

function extractEmailDomain(email: string): string {
  return email.split('@')[1]?.toLowerCase().trim() ?? '';
}

function domainToCompanyName(domain: string): string {
  const base = domain.split('.')[0] ?? domain;
  return base
    .replace(/-/g, ' ')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function parseNameFromEmail(email: string, displayName?: string): { firstName: string; lastName: string } {
  if (displayName) {
    const parts = displayName.trim().split(/\s+/);
    return {
      firstName: parts[0] ?? '',
      lastName: parts.slice(1).join(' ') || '',
    };
  }

  // Try to parse from local part of email: "john.doe@..." → John, Doe
  const localPart = email.split('@')[0] ?? '';
  const nameParts = localPart
    .replace(/[._-]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase());

  return {
    firstName: nameParts[0] ?? '',
    lastName: nameParts.slice(1).join(' ') || '',
  };
}

export const contactAutoCreateService = {
  /**
   * Auto-create a contact and optional company from an email sender.
   * Idempotent — returns existing contact if one already exists.
   *
   * @returns The contact (created or existing), or null if the email is from
   *          the integration account itself (outbound).
   */
  async ensureContactFromEmail(
    workspaceId: string,
    senderEmail: string,
    senderName?: string,
    integrationEmail?: string,
  ): Promise<ContactRecord | null> {
    const normalizedEmail = senderEmail.toLowerCase().trim();

    // Don't create a contact for the integration email itself
    if (integrationEmail && normalizedEmail === integrationEmail.toLowerCase().trim()) {
      return null;
    }

    // Check if contact already exists
    const existing = await contactRepository.findByEmail(workspaceId, normalizedEmail);
    if (existing) return existing;

    // Parse name
    const { firstName, lastName } = parseNameFromEmail(normalizedEmail, senderName);
    const displayName = [firstName, lastName].filter(Boolean).join(' ') || normalizedEmail;

    // Auto-create company from domain (if not personal)
    const domain = extractEmailDomain(normalizedEmail);
    let company: CompanyRecord | null = null;

    if (domain && !PERSONAL_DOMAINS.has(domain)) {
      const existingCompany = await companyRepository.findByDomain(workspaceId, domain);
      if (existingCompany) {
        company = existingCompany;
      } else {
        const companyId = `co_${ulid()}`;
        const companyName = domainToCompanyName(domain);
        const now = new Date().toISOString();

        company = {
          companyId,
          workspaceId,
          name: companyName,
          domain,
          tags: [],
          source: 'auto_email',
          _search: [companyName, domain].join(' ').toLowerCase(),
          peopleCount: 0,
          dealsCount: 0,
          createdAt: now,
          updatedAt: now,
        };

        await companyRepository.create(company);
        logger.info('Company auto-created from inbox email', { workspaceId, companyId, domain });
      }
    }

    // Create the contact
    const contactId = `ct_${ulid()}`;
    const now = new Date().toISOString();

    const contact: ContactRecord = {
      contactId,
      workspaceId,
      type: 'person',
      email: normalizedEmail,
      firstName,
      lastName,
      displayName,
      emailDomain: domain || undefined,
      companyId: company?.companyId,
      companyName: company?.name,
      tags: [],
      source: 'auto_email',
      _search: [displayName, normalizedEmail, company?.name].filter(Boolean).join(' ').toLowerCase(),
      createdAt: now,
      updatedAt: now,
    };

    await contactRepository.create(contact);
    logger.info('Contact auto-created from inbox email', { workspaceId, contactId, email: normalizedEmail });

    return contact;
  },
};
