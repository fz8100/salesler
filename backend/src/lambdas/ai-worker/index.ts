import type { EventBridgeEvent } from 'aws-lambda';
import { logger } from '@/lib/logger';
import { emailRepository } from '@/features/email/email.repository';
import { emailClassificationService } from '@/features/ai/emailClassification.service';
import { dealExtractionService } from '@/features/ai/dealExtraction.service';
import { proposalGenerationService } from '@/features/ai/proposalGeneration.service';
import { withRetry } from '@/lib/retry';

interface EmailReceivedDetail {
  workspaceId: string;
  emailId: string;
  threadId: string;
  from: string;
  subject: string;
  direction: 'inbound' | 'outbound';
}

interface ProposalGenerateDetail {
  workspaceId: string;
  proposalId: string;
}

async function handleEmailReceived(detail: EmailReceivedDetail): Promise<void> {
  const { workspaceId, emailId, direction } = detail;

  // Only classify inbound emails — outbound are emails the user sent
  if (direction !== 'inbound') {
    return;
  }

  // Load full email record for classification
  const email = await emailRepository.getById(workspaceId, emailId);
  if (!email) {
    logger.warn('Email not found for classification', { workspaceId, emailId });
    return;
  }

  // Classify
  const classification = await withRetry(
    () =>
      emailClassificationService.classifyEmail({
        workspaceId,
        emailMessageId: email.messageId,
        from: email.from,
        fromName: email.fromName,
        to: email.to,
        subject: email.subject,
        bodyText: email.bodyText,
        integrationEmail: email.integrationEmail,
      }),
    { maxAttempts: 2 },
  );

  // Sprint 11 fix: write classification back to email record BEFORE the early-return guard.
  // This ensures non-sales emails also get their classification fields saved.
  await emailRepository
    .updateClassification(workspaceId, email.SK, {
      isSalesEmail: classification.isSales,
      classificationConfidence: classification.confidence,
      classificationCategory: classification.category,
    })
    .catch((err) =>
      logger.warn('Failed to update email classification fields', { err, emailId }),
    );

  // Only proceed to deal extraction if sales and high confidence
  if (!classification.isSales || classification.confidence < 0.7) {
    logger.info('Email not classified as sales — skipping deal extraction', {
      workspaceId,
      emailId,
      isSales: classification.isSales,
      confidence: classification.confidence,
    });
    return;
  }

  // Extract deal and create entities
  await withRetry(
    () =>
      dealExtractionService.extractAndCreateDeal({
        workspaceId,
        emailId,
        messageId: email.messageId,
        threadId: email.threadId,
        from: email.from,
        fromName: email.fromName,
        subject: email.subject,
        bodyText: email.bodyText,
        integrationEmail: email.integrationEmail,
      }),
    { maxAttempts: 2 },
  );
}

async function handleProposalGenerate(detail: ProposalGenerateDetail): Promise<void> {
  const { workspaceId, proposalId } = detail;
  // Generation service handles all error recovery and DDB updates internally
  await proposalGenerationService.generateProposal(workspaceId, proposalId);
}

export async function handler(
  event: EventBridgeEvent<string, unknown>,
): Promise<void> {
  const detailType = event['detail-type'];
  const source = event.source;

  logger.info('ai-worker event received', { source, detailType });

  try {
    if (source === 'app.email' && detailType === 'email.received') {
      await handleEmailReceived(event.detail as EmailReceivedDetail);
    } else if (source === 'app.proposal' && detailType === 'proposal.generate') {
      await handleProposalGenerate(event.detail as ProposalGenerateDetail);
    } else {
      logger.info('ai-worker: unhandled event type', { source, detailType });
    }
  } catch (err) {
    logger.error('ai-worker handler failed', err, { source, detailType });
    // Re-throw to trigger EventBridge retry (Lambda DLQ if configured)
    throw err;
  }
}
