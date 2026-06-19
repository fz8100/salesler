import type { EventBridgeEvent } from 'aws-lambda';
import { logger } from '@/lib/logger';
import { handleEmailReceived, handleEmailBatchClassify, handleReclassifyAll } from './handlers/classifyEmail';
import type { EmailReceivedDetail, EmailBatchClassifyDetail } from './handlers/classifyEmail';
import { handleProposalGenerate } from './handlers/generateProposal';
import type { ProposalGenerateDetail } from './handlers/generateProposal';
import { handleFollowupDraftRequested } from './handlers/draftFollowup';
import { handleVoiceMemoUploaded } from './handlers/processVoice';
import { handleExtensionDmReceived } from './handlers/processDm';
import type { ExtensionDmReceivedDetail } from './handlers/processDm';
import type { FollowupDraftEventDetail } from '@/features/followup/followup.types';
import type { VoiceMemoEventDetail } from '@/features/voice/voice.types';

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
    } else if (source === 'app.email' && detailType === 'email.reclassify_all') {
      await handleReclassifyAll(event.detail as { workspaceId: string });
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
