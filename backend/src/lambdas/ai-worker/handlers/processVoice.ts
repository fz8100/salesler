import { logger } from '@/lib/logger';
import { voiceMemoService } from '@/features/voice/voiceMemo.service';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { withRetry } from '@/lib/retry';
import type { VoiceMemoEventDetail } from '@/features/voice/voice.types';

export async function handleVoiceMemoUploaded(detail: VoiceMemoEventDetail): Promise<void> {
  const { workspaceId, userId, memoId } = detail;
  const channels = [`workspace:${workspaceId}`, `user:${userId}`];

  publishRealtimeEvent(channels, {
    type: REALTIME_EVENTS.VOICE_MEMO_PROGRESS,
    memoId,
    message: 'Transcribing audio...',
  }).catch((err: unknown) => { logger.warn('Failed to broadcast voice memo progress', { err, memoId }); });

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
    }).catch((e: unknown) => {
      logger.warn('Failed to broadcast voice memo failure', { e, memoId });
    });

    throw err;
  }
}
