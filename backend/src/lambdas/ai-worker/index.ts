import type { EventBridgeEvent } from 'aws-lambda';
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';
import { ddb, TABLE } from '@/lib/ddb';
import { canUseFeature } from '@/constants';
import type { Tier } from '@/constants';
import { emailRepository } from '@/features/email/email.repository';
import { emailClassificationService } from '@/features/ai/emailClassification.service';
import type { ClassifyEmailInput } from '@/features/ai/emailClassification.service';
import { dealExtractionService } from '@/features/ai/dealExtraction.service';
import { proposalGenerationService } from '@/features/ai/proposalGeneration.service';
import { followupDraftService } from '@/features/followup/followupDraft.service';
import { voiceMemoService } from '@/features/voice/voiceMemo.service';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { postToConnections } from '@/lib/wsBroadcast';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { withRetry } from '@/lib/retry';
import type { FollowupDraftEventDetail } from '@/features/followup/followup.types';
import type { VoiceMemoEventDetail } from '@/features/voice/voice.types';

async function getWorkspaceTier(workspaceId: string): Promise<Tier> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      ProjectionExpression: 'tier',
    }),
  );
  return ((result.Item as { tier?: Tier } | undefined)?.tier) ?? 'free';
}

interface ExtensionDmReceivedDetail {
  workspaceId: string;
  conversationId: string;
  source: 'twitter_dm' | 'linkedin_dm';
  participantHandle: string;
  participantName: string;
  messageText: string;
  messageId: string;
}

interface EmailReceivedDetail {
  workspaceId: string;
  emailId: string;
  threadId: string;
  from: string;
  subject: string;
  direction: 'inbound' | 'outbound';
}

interface EmailBatchClassifyDetail {
  workspaceId: string;
  emailIds: string[];
  integrationEmail: string;
}

interface ProposalGenerateDetail {
  workspaceId: string;
  proposalId: string;
}

async function handleEmailReceived(detail: EmailReceivedDetail): Promise<void> {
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
      }),
    { maxAttempts: 2 },
  );

  await emailRepository
    .updateClassification(workspaceId, email.SK, {
      isSalesEmail: classification.isSales,
      classificationConfidence: classification.confidence,
      classificationCategory: classification.category,
    })
    .catch((err) =>
      logger.warn('Failed to update email classification fields', { err, emailId }),
    );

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
async function handleEmailBatchClassify(detail: EmailBatchClassifyDetail): Promise<void> {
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
      .catch((err) =>
        logger.warn('Failed to update email classification fields', {
          err,
          emailId: input.emailId,
        }),
      );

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

async function handleProposalGenerate(detail: ProposalGenerateDetail): Promise<void> {
  const { workspaceId, proposalId } = detail;
  await proposalGenerationService.generateProposal(workspaceId, proposalId);
}

async function handleVoiceMemoUploaded(detail: VoiceMemoEventDetail): Promise<void> {
  const { workspaceId, userId, memoId } = detail;
  const channels = [`workspace:${workspaceId}`, `user:${userId}`];

  publishRealtimeEvent(channels, {
    type: REALTIME_EVENTS.VOICE_MEMO_PROGRESS,
    memoId,
    message: 'Transcribing audio...',
  }).catch((err) =>
    logger.warn('Failed to broadcast voice memo progress', { err, memoId }),
  );

  try {
    await withRetry(() => voiceMemoService.processMemo(detail), { maxAttempts: 2 });

    await publishRealtimeEvent(channels, {
      type: REALTIME_EVENTS.VOICE_MEMO_COMPLETE,
      memoId,
    });

    logger.info('Voice memo processed and broadcast', { memoId, workspaceId });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error('Voice memo processing failed', err, { memoId, workspaceId });

    publishRealtimeEvent(channels, {
      type: REALTIME_EVENTS.VOICE_MEMO_FAILED,
      memoId,
      error: errorMessage,
    }).catch((e) =>
      logger.warn('Failed to broadcast voice memo failure', { e, memoId }),
    );

    throw err;
  }
}

async function handleFollowupDraftRequested(detail: FollowupDraftEventDetail): Promise<void> {
  const { draftId, workspaceId, userId } = detail;
  const channels = [`workspace:${workspaceId}`, `user:${userId}`];

  publishRealtimeEvent(channels, {
    type: REALTIME_EVENTS.FOLLOWUP_DRAFT_PROGRESS,
    draftId,
    percent: 30,
    message: 'Loading context...',
  }).catch((err) =>
    logger.warn('Failed to broadcast followup draft progress', { err, draftId }),
  );

  try {
    const draftText = await withRetry(
      () =>
        followupDraftService.generateDraft(detail, async (delta) => {
          await postToConnections(channels, {
            type: REALTIME_EVENTS.FOLLOWUP_DRAFT_DELTA,
            draftId,
            delta,
          });
        }),
      { maxAttempts: 2 },
    );

    // Persist to DDB so the frontend can poll for the result when
    // WebSocket is unavailable (local dev, reconnection gap, etc.)
    await followupDraftService.completeDraft(workspaceId, draftId, draftText);

    await publishRealtimeEvent(channels, {
      type: REALTIME_EVENTS.FOLLOWUP_DRAFT_COMPLETE,
      draftId,
      draftText,
    });

    logger.info('Follow-up draft generated and broadcast', { draftId, workspaceId });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error('Follow-up draft generation failed', err, { draftId, workspaceId });

    // Persist failure so the frontend can poll and show an error
    followupDraftService.failDraft(workspaceId, draftId, errorMessage).catch((e) =>
      logger.warn('Failed to persist draft failure', { e, draftId }),
    );

    publishRealtimeEvent(channels, {
      type: REALTIME_EVENTS.FOLLOWUP_DRAFT_FAILED,
      draftId,
      error: errorMessage,
    }).catch((e) =>
      logger.warn('Failed to broadcast followup draft failure', { e, draftId }),
    );

    throw err;
  }
}

async function handleExtensionDmReceived(detail: ExtensionDmReceivedDetail): Promise<void> {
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

export async function handler(
  event: EventBridgeEvent<string, unknown>,
): Promise<void> {
  const detailType = event['detail-type'];
  const source = event.source;

  logger.info('ai-worker event received', { source, detailType });

  try {
    if (source === 'app.email' && detailType === 'email.received') {
      await handleEmailReceived(event.detail as EmailReceivedDetail);
    } else if (source === 'app.email' && detailType === 'email.batch_classify') {
      await handleEmailBatchClassify(event.detail as EmailBatchClassifyDetail);
    } else if (source === 'app.proposal' && detailType === 'proposal.generate') {
      await handleProposalGenerate(event.detail as ProposalGenerateDetail);
    } else if (source === 'app.followup' && detailType === 'followup.draft_requested') {
      await handleFollowupDraftRequested(event.detail as FollowupDraftEventDetail);
    } else if (source === 'app.voice' && detailType === 'voice.memo_uploaded') {
      await handleVoiceMemoUploaded(event.detail as VoiceMemoEventDetail);
    } else if (source === 'app.extension' && detailType === 'extension.dm_received') {
      await handleExtensionDmReceived(event.detail as ExtensionDmReceivedDetail);
    } else {
      logger.info('ai-worker: unhandled event type', { source, detailType });
    }
  } catch (err) {
    logger.error('ai-worker handler failed', err, { source, detailType });
    throw err;
  }
}
