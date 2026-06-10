import { z } from 'zod';
import { ulid } from 'ulid';
import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { recordUsage } from './usage.service';
import {
  EXTRACTION_SYSTEM_PROMPT,
  EXTRACTION_PROMPT_VERSION,
  PERSONAL_DOMAINS,
} from './classification.prompts';
import { contactRepository } from '@/features/contacts/contact.repository';
import { companyRepository } from '@/features/contacts/company.repository';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { stagesRepository } from '@/features/deals/stages.repository';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { dispatchNotification } from '@/features/notifications/notification.dispatcher';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import type { ContactRecord, CompanyRecord } from '@/features/contacts/contact.types';
import type { DealRecord } from '@/features/deals/deal.types';

const ExtractionSchema = z.object({
  dealName: z.string().max(200),
  company: z.object({
    name: z.string().nullable(),
    domain: z.string().nullable(),
  }),
  primaryContact: z.object({
    email: z.string().email(),
    firstName: z.string(),
    lastName: z.string(),
    title: z.string().nullable(),
  }),
  stage: z.string().max(100),
  value: z.number().nullable(),
  summary: z.string().max(500),
  confidence: z.number().min(0).max(1),
  isNewDeal: z.boolean(),
});

export type DealExtractionResult = z.infer<typeof ExtractionSchema>;

interface ExtractDealInput {
  workspaceId: string;
  emailId: string;
  messageId: string;
  threadId: string;
  from: string;
  fromName?: string;
  subject: string;
  bodyText?: string;
  integrationEmail: string;
}

// Guess company name from domain: "acme-corp.com" → "Acme Corp"
function domainToCompanyName(domain: string): string {
  const base = domain.split('.')[0] ?? domain;
  return base
    .replace(/-/g, ' ')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

async function findOrCreateContact(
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

async function findOrCreateCompany(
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

export const dealExtractionService = {
  async extractAndCreateDeal(input: ExtractDealInput): Promise<DealRecord | null> {
    // Idempotency: check if we already created a deal from this specific email
    const existingDealFromEmail = await dealRepository.findBySourceEmail(
      input.workspaceId,
      input.emailId,
    );
    if (existingDealFromEmail) {
      logger.info('Deal already created from this email — skipping', {
        workspaceId: input.workspaceId,
        emailId: input.emailId,
        dealId: existingDealFromEmail.dealId,
      });
      return existingDealFromEmail;
    }

    // S11.01: Thread-based deal matching — link emails from the same Gmail thread
    if (input.threadId) {
      const existingDealId = await dealRepository.findDealByThreadId(input.workspaceId, input.threadId);
      if (existingDealId) {
        const existingDeal = await dealRepository.getById(input.workspaceId, existingDealId);
        if (existingDeal && existingDeal.status === 'open' && !existingDeal.deletedAt && !existingDeal.userArchived) {
          const now = new Date().toISOString();
          await activityRepository.create({
            activityId: `act_${ulid()}`,
            dealId: existingDealId,
            workspaceId: input.workspaceId,
            type: 'email_received',
            title: `Email: ${input.subject}`,
            description: `Thread email from ${input.from}`,
            metadata: { emailId: input.emailId, threadId: input.threadId, from: input.from },
            createdAt: now,
          });
          logger.info('Email linked to deal via thread matching', {
            workspaceId: input.workspaceId,
            dealId: existingDealId,
            emailId: input.emailId,
            threadId: input.threadId,
          });
          return existingDeal;
        }
      }
    }

    // S11.03: Check if sender has had deals archived (negative feedback signal)
    const senderEmail = input.from.includes('<')
      ? (input.from.match(/<([^>]+)>/)?.[1] ?? input.from)
      : input.from;
    const archivedFromSender = await dealRepository.findArchivedBySender(
      input.workspaceId,
      senderEmail.toLowerCase(),
    );
    if (archivedFromSender) {
      logger.info('Sender has archived deals — skipping auto-creation', {
        workspaceId: input.workspaceId,
        emailId: input.emailId,
        senderEmail,
        archivedDealId: archivedFromSender.dealId,
      });
      return null;
    }

    const bodyTruncated = (input.bodyText ?? '').slice(0, 2000);

    // H-43: Fetch workspace stages dynamically for the AI tool schema
    const wsStagesRecord = await stagesRepository.get(input.workspaceId);
    const wsStageNames = wsStagesRecord.stages
      .filter((s) => !s.isTerminal)
      .map((s) => s.id);

    const userContent = [
      `Thread subject: ${input.subject}`,
      '',
      'Email:',
      `From: ${input.from}${input.fromName ? ` (${input.fromName})` : ''}`,
      `Body: ${bodyTruncated || '(empty)'}`,
    ].join('\n');

    const response = await anthropic.messages.create({
      model: MODELS.HAIKU,
      max_tokens: 400,
      system: [
        {
          type: 'text',
          text: EXTRACTION_SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      tools: [
        {
          name: 'extract_deal',
          description: 'Extract sales deal information from this email',
          input_schema: {
            type: 'object',
            properties: {
              dealName: { type: 'string', description: 'Suggested deal name: "[Company] — [topic]"' },
              company: {
                type: 'object',
                properties: {
                  name: { type: ['string', 'null'] },
                  domain: { type: ['string', 'null'], description: 'Email domain e.g. acme.com' },
                },
                required: ['name', 'domain'],
              },
              primaryContact: {
                type: 'object',
                properties: {
                  email: { type: 'string' },
                  firstName: { type: 'string' },
                  lastName: { type: 'string' },
                  title: { type: ['string', 'null'] },
                },
                required: ['email', 'firstName', 'lastName', 'title'],
              },
              stage: {
                type: 'string',
                ...(wsStageNames.length > 0 ? { enum: wsStageNames } : {}),
                description: `Estimated pipeline stage based on email content. Available stages: ${wsStageNames.join(', ')}`,
              },
              value: { type: ['number', 'null'], description: 'Deal value in dollars ONLY if an explicit monetary amount is stated in the email (e.g. "$10,000", "10k budget"). Must be null if no specific amount is mentioned — never guess or estimate.' },
              summary: { type: 'string', description: 'One-sentence deal summary' },
              confidence: { type: 'number', description: '0.0-1.0 confidence in extraction accuracy' },
              isNewDeal: { type: 'boolean', description: 'Whether this should be a brand-new deal' },
            },
            required: ['dealName', 'company', 'primaryContact', 'stage', 'value', 'summary', 'confidence', 'isNewDeal'],
          },
        },
      ],
      tool_choice: { type: 'tool', name: 'extract_deal' },
      messages: [{ role: 'user', content: userContent }],
    });

    const toolUse = response.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('No tool use in extraction response');
    }

    const extraction = ExtractionSchema.parse(toolUse.input);

    recordUsage({
      workspaceId: input.workspaceId,
      feature: 'deal_extraction',
      model: MODELS.HAIKU,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
        cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
      },
    }).catch((err) => logger.warn('Failed to record AI usage', { err }));

    logger.info('Deal extraction complete', {
      workspaceId: input.workspaceId,
      emailId: input.emailId,
      extractedStage: extraction.stage,
      confidence: extraction.confidence,
      promptVersion: EXTRACTION_PROMPT_VERSION,
    });

    // Resolve company
    let company: CompanyRecord | null = null;
    const contactDomain = extraction.primaryContact.email.split('@')[1] ?? '';
    const companyDomain = extraction.company.domain ?? contactDomain;
    if (companyDomain) {
      const companyName = extraction.company.name ?? domainToCompanyName(companyDomain);
      company = await findOrCreateCompany(input.workspaceId, companyDomain, companyName);
    }

    // Resolve contact
    const contact = await findOrCreateContact(
      input.workspaceId,
      extraction.primaryContact.email,
      extraction.primaryContact.firstName,
      extraction.primaryContact.lastName,
      extraction.primaryContact.title,
      company?.companyId,
      company?.name,
    );

    // Check for existing open deals with this contact (within 90 days)
    const existingDeals = await dealRepository.listByContact(input.workspaceId, contact.contactId);
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString();
    const recentOpenDeal = existingDeals.find(
      (d) =>
        d.status === 'open' &&
        !d.userArchived &&
        d.createdAt > ninetyDaysAgo,
    );

    const now = new Date().toISOString();

    if (recentOpenDeal) {
      // Add as activity to existing deal — don't create a new one
      await activityRepository.create({
        activityId: `act_${ulid()}`,
        dealId: recentOpenDeal.dealId,
        workspaceId: input.workspaceId,
        type: 'email_received',
        title: `Email: ${input.subject}`,
        description: extraction.summary,
        metadata: { emailId: input.emailId, threadId: input.threadId, from: input.from },
        createdAt: now,
      });

      // S11.01: Store thread mapping for future multi-thread matching
      if (input.threadId) {
        dealRepository.putThreadMapping(input.workspaceId, input.threadId, recentOpenDeal.dealId)
          .catch((err) => logger.warn('Failed to store thread mapping', { err }));
      }

      logger.info('Email added as activity to existing deal', {
        workspaceId: input.workspaceId,
        dealId: recentOpenDeal.dealId,
        emailId: input.emailId,
      });

      return recentOpenDeal;
    }

    // H-43: Fetch workspace stages dynamically instead of relying on hardcoded IDs
    const stagesRecord = await stagesRepository.get(input.workspaceId);
    const nonTerminalStages = stagesRecord.stages.filter((s) => !s.isTerminal);

    // Try to match by stage ID first, then by name (case-insensitive), then fall back to first non-terminal
    const matchedStage =
      nonTerminalStages.find((s) => s.id === extraction.stage) ??
      nonTerminalStages.find((s) => s.name.toLowerCase() === extraction.stage.toLowerCase()) ??
      nonTerminalStages[0];

    if (!matchedStage) {
      logger.warn('No suitable stage found for auto-created deal', { workspaceId: input.workspaceId });
      return null;
    }

    // Create the deal
    const dealId = `dl_${ulid()}`;
    const deal: DealRecord = {
      dealId,
      workspaceId: input.workspaceId,
      name: extraction.dealName,
      value: extraction.value != null ? Math.round(extraction.value * 100) : 0, // dollars → cents
      stage: matchedStage.id,
      stageName: matchedStage.name,
      contactId: contact.contactId,
      contactName: contact.displayName,
      companyId: company?.companyId,
      companyName: company?.name,
      tags: [],
      source: 'auto_email',
      sourceEmailId: input.emailId,
      sourceClassifierConfidence: extraction.confidence,
      aiSuggestedStage: matchedStage.id,
      status: 'open',
      daysInStage: 0,
      stageEnteredAt: now,
      _search: [extraction.dealName, contact.displayName, company?.name]
        .filter(Boolean)
        .join(' ')
        .toLowerCase(),
      createdAt: now,
      updatedAt: now,
    };

    await dealRepository.create(deal);

    // Add "created" activity
    await activityRepository.create({
      activityId: `act_${ulid()}`,
      dealId,
      workspaceId: input.workspaceId,
      type: 'created',
      title: `Deal auto-created from email: "${input.subject}"`,
      description: extraction.summary,
      metadata: {
        emailId: input.emailId,
        threadId: input.threadId,
        from: input.from,
        confidence: extraction.confidence,
        source: 'ai',
      },
      createdAt: now,
    });

    // S11.01: Store thread mapping for future multi-thread matching
    if (input.threadId) {
      dealRepository.putThreadMapping(input.workspaceId, input.threadId, dealId)
        .catch((err) => logger.warn('Failed to store thread mapping', { err }));
    }

    // Broadcast real-time event
    publishRealtimeEvent([`workspace:${input.workspaceId}`], {
      type: REALTIME_EVENTS.DEAL_AUTO_CREATED,
      dealId,
      workspaceId: input.workspaceId,
      deal: {
        dealId: deal.dealId,
        name: deal.name,
        value: deal.value,
        stage: deal.stage,
        stageName: deal.stageName,
        source: 'auto_email',
      },
    }).catch((err) => logger.warn('Failed to publish deal.auto_created realtime event', { err, dealId }));

    // S19.05: Dispatch deal_auto_created notification to all workspace members
    membershipRepository.listByWorkspace(input.workspaceId).then((members) => {
      const valueFmt = deal.value ? ` ($${(deal.value / 100).toLocaleString()})` : '';
      dispatchNotification({
        type: 'deal_auto_created',
        workspaceId: input.workspaceId,
        recipientUserIds: members.map((m) => m.userId),
        title: `New deal auto-created`,
        body: `${deal.name}${valueFmt} was automatically created from an email`,
        linkUrl: `/deals/${dealId}`,
        metadata: { dealId, source: 'auto_email', emailId: input.emailId },
        idempotencyKey: `deal_auto_created:${dealId}`,
      });
    }).catch((err) => logger.warn('Failed to dispatch deal_auto_created notification', { err, dealId }));

    logger.info('Deal auto-created from email', {
      workspaceId: input.workspaceId,
      dealId,
      emailId: input.emailId,
      contactId: contact.contactId,
      stage: matchedStage.id,
    });

    return deal;
  },
};
