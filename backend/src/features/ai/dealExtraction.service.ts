import { ulid } from 'ulid';
import { logger } from '@/lib/logger';
import { dealRepository } from '@/features/deals/deal.repository';
import { activityRepository } from '@/features/deals/activity.repository';
import { stagesRepository } from '@/features/deals/stages.repository';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { dispatchNotification } from '@/features/notifications/notification.dispatcher';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import type { DealRecord } from '@/features/deals/deal.types';
import type { CompanyRecord } from '@/features/contacts/contact.types';
import { classifyDealFromEmail, type ExtractDealInput } from './dealExtraction.classifier';
import { domainToCompanyName, findOrCreateContact, findOrCreateCompany } from './dealExtraction.matcher';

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

    // AI extraction
    const extraction = await classifyDealFromEmail(input);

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
          .catch((err: unknown) => { logger.warn('Failed to store thread mapping', { err }); });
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
      value: extraction.value != null ? Math.round(extraction.value * 100) : 0, // dollars -> cents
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
        .catch((err: unknown) => { logger.warn('Failed to store thread mapping', { err }); });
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
    }).catch((err: unknown) => { logger.warn('Failed to publish deal.auto_created realtime event', { err, dealId }); });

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
    }).catch((err: unknown) => { logger.warn('Failed to dispatch deal_auto_created notification', { err, dealId }); });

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
