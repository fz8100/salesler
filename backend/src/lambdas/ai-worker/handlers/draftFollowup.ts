import { logger } from '@/lib/logger';
import { followupDraftService } from '@/features/followup/followupDraft.service';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { postToConnections } from '@/lib/wsBroadcast';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { withRetry } from '@/lib/retry';
import type { FollowupDraftEventDetail } from '@/features/followup/followup.types';

export async function handleFollowupDraftRequested(detail: FollowupDraftEventDetail): Promise<void> {
  const { draftId, workspaceId, userId } = detail;
  const channels = [`workspace:${workspaceId}`, `user:${userId}`];

  publishRealtimeEvent(channels, {
    type: REALTIME_EVENTS.FOLLOWUP_DRAFT_PROGRESS,
    draftId,
    percent: 30,
    message: 'Loading context...',
  }).catch((err: unknown) => { logger.warn('Failed to broadcast followup draft progress', { err, draftId }); });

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
    followupDraftService.failDraft(workspaceId, draftId, errorMessage).catch((e: unknown) => {
      logger.warn('Failed to persist draft failure', { e, draftId });
    });

    publishRealtimeEvent(channels, {
      type: REALTIME_EVENTS.FOLLOWUP_DRAFT_FAILED,
      draftId,
      error: errorMessage,
    }).catch((e: unknown) => {
      logger.warn('Failed to broadcast followup draft failure', { e, draftId });
    });

    throw err;
  }
}
