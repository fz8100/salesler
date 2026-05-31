import type { EventBridgeEvent } from 'aws-lambda';
import { logger } from '@/lib/logger';
import { emailRepository } from '@/features/email/email.repository';
import { emailClassificationService } from '@/features/ai/emailClassification.service';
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

  if (direction !== 'inbound') {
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

  if (!classification.isSales || classification.confidence < 0.7) {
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

    await publishRealtimeEvent(channels, {
      type: REALTIME_EVENTS.FOLLOWUP_DRAFT_COMPLETE,
      draftId,
      draftText,
    });

    logger.info('Follow-up draft generated and broadcast', { draftId, workspaceId });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    logger.error('Follow-up draft generation failed', err, { draftId, workspaceId });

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
    } else if (source === 'app.followup' && detailType === 'followup.draft_requested') {
      await handleFollowupDraftRequested(event.detail as FollowupDraftEventDetail);
    } else if (source === 'app.voice' && detailType === 'voice.memo_uploaded') {
      await handleVoiceMemoUploaded(event.detail as VoiceMemoEventDetail);
    } else {
      logger.info('ai-worker: unhandled event type', { source, detailType });
    }
  } catch (err) {
    logger.error('ai-worker handler failed', err, { source, detailType });
    throw err;
  }
}
