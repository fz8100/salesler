import { logger } from '@/lib/logger';
import { canUseFeature } from '@/constants';
import { emailClassificationService } from '@/features/ai/emailClassification.service';
import { dealExtractionService } from '@/features/ai/dealExtraction.service';
import { withRetry } from '@/lib/retry';
import { getWorkspaceTier } from './classifyEmail';

export interface ExtensionDmReceivedDetail {
  workspaceId: string;
  conversationId: string;
  source: 'twitter_dm' | 'linkedin_dm';
  participantHandle: string;
  participantName: string;
  messageText: string;
  messageId: string;
}

export async function handleExtensionDmReceived(detail: ExtensionDmReceivedDetail): Promise<void> {
  const { workspaceId, messageText, participantName, source, conversationId, messageId } = detail;

  // GAP-33/34: AI classification and auto-pipeline require Solo+ tier
  const tier = await getWorkspaceTier(workspaceId);
  if (!canUseFeature(tier, 'ai_email_classification')) {
    logger.info('AI DM classification not available for tier', { workspaceId, tier });
    return;
  }

  // Classify using the same email classification service (reuse Haiku-based classifier)
  const classification = await withRetry(
    () =>
      emailClassificationService.classifyEmail({
        workspaceId,
        emailMessageId: messageId,
        from: detail.participantHandle,
        fromName: participantName,
        to: [],
        subject: `DM from ${participantName}`,
        bodyText: messageText,
        integrationEmail: `${source}@extension`,
      }),
    { maxAttempts: 2 },
  );

  if (!classification.isSales || classification.confidence < 0.8) {
    logger.info('DM not classified as sales — skipping deal extraction', {
      workspaceId,
      source,
      conversationId,
      isSales: classification.isSales,
      confidence: classification.confidence,
    });
    return;
  }

  // Auto-create deal for high-confidence sales DMs
  await withRetry(
    () =>
      dealExtractionService.extractAndCreateDeal({
        workspaceId,
        emailId: `dm_${messageId}`,
        messageId,
        threadId: conversationId,
        from: detail.participantHandle,
        fromName: participantName,
        subject: `DM conversation with ${participantName}`,
        bodyText: messageText,
        integrationEmail: `${source}@extension`,
      }),
    { maxAttempts: 2 },
  );

  logger.info('DM classified as sales — deal extraction triggered', {
    workspaceId,
    source,
    conversationId,
    confidence: classification.confidence,
  });
}
