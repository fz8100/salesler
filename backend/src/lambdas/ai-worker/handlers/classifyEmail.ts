import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';
import { ddb, TABLE } from '@/lib/ddb';
import { canUseFeature } from '@/constants';
import type { Tier } from '@/constants';
import { emailRepository } from '@/features/email/email.repository';
import { emailClassificationService } from '@/features/ai/emailClassification.service';
import type { ClassifyEmailInput } from '@/features/ai/emailClassification.service';
import { dealExtractionService } from '@/features/ai/dealExtraction.service';
import { withRetry } from '@/lib/retry';

export async function getWorkspaceTier(workspaceId: string): Promise<Tier> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      ProjectionExpression: 'tier',
    }),
  );
  return ((result.Item as { tier?: Tier } | undefined)?.tier) ?? 'free';
}

export interface EmailReceivedDetail {
  workspaceId: string;
  emailId: string;
  threadId: string;
  from: string;
  subject: string;
  direction: 'inbound' | 'outbound';
}

export interface EmailBatchClassifyDetail {
  workspaceId: string;
  emailIds: string[];
  integrationEmail: string;
}

export async function handleEmailReceived(detail: EmailReceivedDetail): Promise<void> {
  const { workspaceId, emailId, direction } = detail;

  if (direction !== 'inbound') {
    return;
  }

  // GAP-33: AI email classification is gated to Solo+ (Free tier gets no AI classification)
  const tier = await getWorkspaceTier(workspaceId);
  if (!canUseFeature(tier, 'ai_email_classification')) {
    logger.info('AI email classification not available for tier', { workspaceId, tier });
    return;
  }

  const email = await emailRepository.getById(workspaceId, emailId);
  if (!email) {
    logger.warn('Email not found for classification', { workspaceId, emailId });
    return;
  }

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
        isLikelyNewsletter: email.isLikelyNewsletter,
      }),
    { maxAttempts: 2 },
  );

  await emailRepository
    .updateClassification(workspaceId, email.SK, {
      isSalesEmail: classification.isSales,
      classificationConfidence: classification.confidence,
      classificationCategory: classification.category,
    })
    .catch((err: unknown) => { logger.warn('Failed to update email classification fields', { err, emailId }); });

  if (!classification.isSales || classification.confidence < 0.8) {
    logger.info('Email not classified as sales — skipping deal extraction', {
      workspaceId,
      emailId,
      isSales: classification.isSales,
      confidence: classification.confidence,
    });
    return;
  }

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

/**
 * Handle batch classification for emails ingested during IMAP sync.
 * Fetches all emails, classifies them in batched API calls (10 per request),
 * then triggers deal extraction for sales-classified emails.
 */
export async function handleEmailBatchClassify(detail: EmailBatchClassifyDetail): Promise<void> {
  const { workspaceId, emailIds, integrationEmail } = detail;

  // GAP-33: AI email classification is gated to Solo+ (Free tier gets no AI classification)
  const tier = await getWorkspaceTier(workspaceId);
  if (!canUseFeature(tier, 'ai_email_classification')) {
    logger.info('AI email batch classification not available for tier', { workspaceId, tier });
    return;
  }

  logger.info('Batch classification starting', {
    workspaceId,
    emailCount: emailIds.length,
  });

  // Fetch all emails from DynamoDB
  const emails = await Promise.all(
    emailIds.map((id) => emailRepository.getById(workspaceId, id)),
  );

  // Build classification inputs (skip emails that weren't found)
  const inputs: (ClassifyEmailInput & { emailId: string; SK: string; threadId: string })[] = [];

  for (let i = 0; i < emailIds.length; i++) {
    const email = emails[i];
    if (!email) {
      logger.warn('Email not found for batch classification', {
        workspaceId,
        emailId: emailIds[i],
      });
      continue;
    }

    inputs.push({
      workspaceId,
      emailMessageId: email.messageId,
      from: email.from,
      fromName: email.fromName,
      to: email.to,
      subject: email.subject,
      bodyText: email.bodyText,
      integrationEmail,
      isLikelyNewsletter: email.isLikelyNewsletter,
      emailId: email.emailId,
      SK: email.SK,
      threadId: email.threadId,
    });
  }

  if (inputs.length === 0) return;

  // Classify in batches
  const classificationResults = await withRetry(
    () => emailClassificationService.classifyEmailBatch(workspaceId, inputs),
    { maxAttempts: 2 },
  );

  // Update classification fields on email records and trigger deal extraction
  for (const input of inputs) {
    const classification = classificationResults.get(input.emailMessageId);
    if (!classification) continue;

    // Update the email record with classification fields
    emailRepository
      .updateClassification(workspaceId, input.SK, {
        isSalesEmail: classification.isSales,
        classificationConfidence: classification.confidence,
        classificationCategory: classification.category,
      })
      .catch((err: unknown) => { logger.warn('Failed to update email classification fields', {
          err,
          emailId: input.emailId,
        }); });

    // Trigger deal extraction for high-confidence sales emails
    if (classification.isSales && classification.confidence >= 0.8) {
      try {
        await withRetry(
          () =>
            dealExtractionService.extractAndCreateDeal({
              workspaceId,
              emailId: input.emailId,
              messageId: input.emailMessageId,
              threadId: input.threadId,
              from: input.from,
              fromName: input.fromName,
              subject: input.subject,
              bodyText: input.bodyText,
              integrationEmail: input.integrationEmail,
            }),
          { maxAttempts: 2 },
        );
      } catch (err) {
        logger.warn('Deal extraction failed for batch-classified email', {
          err,
          workspaceId,
          emailId: input.emailId,
        });
      }
    }
  }

  logger.info('Batch classification complete', {
    workspaceId,
    total: inputs.length,
    salesCount: [...classificationResults.values()].filter((r) => r.isSales).length,
  });
}

export async function handleReclassifyAll(detail: { workspaceId: string }): Promise<void> {
  const { workspaceId } = detail;

  // Only process for paid tiers
  const tier = await getWorkspaceTier(workspaceId);
  if (!canUseFeature(tier, 'ai_email_classification')) {
    logger.info('Reclassify skipped — tier does not support AI classification', { workspaceId, tier });
    return;
  }

  // Query unclassified inbound emails
  const { items: allEmails } = await emailRepository.list(workspaceId, { limit: 200 });
  const unclassifiedIds = allEmails
    .filter((e) => e.direction === 'inbound' && e.isSalesEmail === undefined)
    .map((e) => e.emailId);

  if (unclassifiedIds.length === 0) {
    logger.info('No unclassified emails to reclassify', { workspaceId });
    return;
  }

  // Fetch full email records with SK (needed for updateClassification)
  const emails = await Promise.all(
    unclassifiedIds.map((id) => emailRepository.getById(workspaceId, id)),
  );

  // Build classification inputs — use messageId as the idempotency key (consistent with batch flow)
  const inputs = [];
  for (const email of emails) {
    if (!email) continue;
    inputs.push({
      workspaceId,
      emailMessageId: email.messageId,
      from: email.from,
      fromName: email.fromName,
      to: email.to,
      subject: email.subject || '',
      bodyText: email.bodyText,
      integrationEmail: email.integrationEmail,
      isLikelyNewsletter: email.isLikelyNewsletter,
      emailId: email.emailId,
      SK: email.SK,
      threadId: email.threadId,
    });
  }

  const classificationResults = await emailClassificationService.classifyEmailBatch(workspaceId, inputs);

  // Update email records and trigger deal extraction (same pattern as handleEmailBatchClassify)
  for (const input of inputs) {
    const classification = classificationResults.get(input.emailMessageId);
    if (!classification) continue;

    // Update the email record with classification fields
    emailRepository
      .updateClassification(workspaceId, input.SK, {
        isSalesEmail: classification.isSales,
        classificationConfidence: classification.confidence,
        classificationCategory: classification.category,
      })
      .catch((err: unknown) => { logger.warn('Failed to update reclassify email fields', {
          err, emailId: input.emailId,
        }); });

    // Trigger deal extraction for high-confidence sales emails
    if (classification.isSales && classification.confidence >= 0.8) {
      try {
        await withRetry(
          () =>
            dealExtractionService.extractAndCreateDeal({
              workspaceId,
              emailId: input.emailId,
              messageId: input.emailMessageId,
              threadId: input.threadId,
              from: input.from,
              fromName: input.fromName,
              subject: input.subject,
              bodyText: input.bodyText,
              integrationEmail: input.integrationEmail,
            }),
          { maxAttempts: 2 },
        );
      } catch (err) {
        logger.warn('Deal extraction failed for reclassified email', {
          err, workspaceId, emailId: input.emailId,
        });
      }
    }
  }

  logger.info('Reclassify completed', { workspaceId, count: inputs.length, dealsCreated: classificationResults.size });
}
