import { ulid } from 'ulid';
import { GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import { getSignedUploadUrl, getSignedDownloadUrl, deleteObject } from '@/lib/s3';
import { transcribeFromUrl } from '@/lib/deepgram';
import { publishEvent } from '@/lib/eventbridge';
import { logger } from '@/lib/logger';
import { TierLimitError, NotFoundError, ValidationError } from '@/lib/errors';
import { canUseFeature, getEffectiveLimit } from '@/constants';
import { voiceRepository } from './voice.repository';
import { voiceExtractionService } from '@/features/ai/voiceExtraction.service';
import type { Tier } from '@/constants';
import type { AuthContext } from '@/features/auth/auth.types';
import type { VoiceMemoRecord, VoiceMemoEventDetail } from './voice.types';
import type { StartRecordingInput, FinalizeRecordingInput, UpdateMemoInput } from './voice.schemas';

// H-11: Maximum age (in ms) for a startRecording → finalizeRecording handoff.
// If finalize is called more than 10 minutes after start, reject as stale/orphaned.
const MAX_UPLOAD_AGE_MS = 10 * 60 * 1000;

// H-11: In-memory map of memoId → uploadedAt timestamp.
// Used to reject orphaned uploads that were started but never finalized promptly.
// For multi-instance deployments, consider moving this to DDB or Redis.
const pendingUploads = new Map<string, number>();

// TODO [H-11]: Configure an S3 Lifecycle Policy on the `voice-memos/` prefix to
// auto-delete objects older than 24 hours that are NOT referenced by a finalized
// VoiceMemoRecord in DDB. This catches any uploads that slip through the 10-minute
// client-side window (e.g., server restart between start and finalize).
// Example rule: Expiration { Days: 1 } with prefix "voice-memos/" and a tag filter
// for objects without a "finalized=true" tag, or use a nightly cleanup Lambda.

function getCurrentYearMonth(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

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

// GAP-72: Get seat count for per-seat limit multiplier
async function getSeatCount(workspaceId: string): Promise<number> {
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE,
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
      ExpressionAttributeValues: {
        ':pk': `WS#${workspaceId}`,
        ':prefix': 'MEMBER#',
      },
      Select: 'COUNT',
    }),
  );
  return result.Count ?? 1;
}

export const voiceMemoService = {
  async checkVoiceAccess(workspaceId: string): Promise<void> {
    const tier = await getWorkspaceTier(workspaceId);
    if (!canUseFeature(tier, 'voice_memos')) {
      throw new TierLimitError(
        'Voice memos require Solo plan or higher. Upgrade to record voice memos.',
      );
    }
  },

  async getUsage(workspaceId: string): Promise<{ used: number; limit: number | null; remaining: number | null; resetAt: string }> {
    const tier = await getWorkspaceTier(workspaceId);
    const seatCount = tier === 'team' ? await getSeatCount(workspaceId) : 1;
    const limit = getEffectiveLimit(tier, 'voice_memos_per_month', seatCount);
    const yearMonth = getCurrentYearMonth();
    const used = await voiceRepository.getMonthlyUsage(workspaceId, yearMonth);

    const now = new Date();
    const nextMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    const resetAt = nextMonth.toISOString();

    return { used, limit, remaining: limit === null ? null : Math.max(0, limit - used), resetAt };
  },

  async startRecording(ctx: AuthContext, _input: StartRecordingInput): Promise<{ memoId: string; uploadUrl: string; audioS3Key: string }> {
    await this.checkVoiceAccess(ctx.workspaceId);

    const memoId = `vm_${ulid()}`;
    const audioS3Key = `voice-memos/${ctx.workspaceId}/${memoId}.webm`;
    const uploadUrl = await getSignedUploadUrl(audioS3Key, 'audio/webm', 600);

    // H-11: Track when the upload was initiated so finalizeRecording can reject stale uploads
    pendingUploads.set(memoId, Date.now());

    logger.info('Voice memo recording started', { memoId, workspaceId: ctx.workspaceId });
    return { memoId, uploadUrl, audioS3Key };
  },

  async finalizeRecording(ctx: AuthContext, memoId: string, input: FinalizeRecordingInput): Promise<void> {
    await this.checkVoiceAccess(ctx.workspaceId);

    // H-11: Verify the upload was started recently to prevent orphaned/stale uploads
    const uploadedAt = pendingUploads.get(memoId);
    pendingUploads.delete(memoId); // Clean up regardless of outcome
    if (uploadedAt && Date.now() - uploadedAt > MAX_UPLOAD_AGE_MS) {
      // Attempt to clean up the orphaned S3 object
      await deleteObject(input.audioS3Key).catch((err) =>
        logger.warn('Failed to delete orphaned voice memo from S3', { err, memoId }),
      );
      throw new ValidationError(
        'Voice memo upload has expired. Please record again. Uploads must be finalized within 10 minutes.',
      );
    }

    // Check quota — voice memos tracked by count, not minutes (GAP-72: with per-seat multiplier)
    const tier = await getWorkspaceTier(ctx.workspaceId);
    const seatCount = tier === 'team' ? await getSeatCount(ctx.workspaceId) : 1;
    const limit = getEffectiveLimit(tier, 'voice_memos_per_month', seatCount);
    if (limit !== null) {
      const yearMonth = getCurrentYearMonth();
      const used = await voiceRepository.getMonthlyUsage(ctx.workspaceId, yearMonth);
      if (used >= limit) {
        throw new TierLimitError(
          `You have used ${used} of ${limit} voice memos this month. Upgrade for more.`,
        );
      }
    }

    // Create memo record in processing state
    const now = new Date().toISOString();
    const retentionDays = tier === 'team' ? 365 : 90;
    const audioDeleteAt = Math.floor(Date.now() / 1000) + retentionDays * 86400;

    const memo: VoiceMemoRecord = {
      workspaceId: ctx.workspaceId,
      memoId,
      userId: ctx.userId,
      dealId: input.dealId,
      title: 'Processing...',
      audioS3Key: input.audioS3Key,
      audioDurationSeconds: input.durationSeconds,
      transcript: '',
      language: 'en',
      status: 'processing',
      createdAt: now,
      audioDeleteAt,
    };

    await voiceRepository.create(memo);

    // Increment usage (count-based, not minutes)
    const yearMonth = getCurrentYearMonth();
    await voiceRepository.incrementUsage(ctx.workspaceId, yearMonth, 1);

    // Publish event for async processing
    const detail: VoiceMemoEventDetail = {
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      memoId,
      audioS3Key: input.audioS3Key,
      dealId: input.dealId,
    };

    await publishEvent('voice.memo_uploaded', detail as unknown as Record<string, unknown>);
    logger.info('Voice memo finalized, processing queued', { memoId, workspaceId: ctx.workspaceId });
  },

  async processMemo(detail: VoiceMemoEventDetail): Promise<void> {
    const { workspaceId, memoId, audioS3Key, dealId } = detail;

    // Get signed URL for Deepgram to read the audio
    const audioUrl = await getSignedDownloadUrl(audioS3Key, 3600);

    // Transcribe
    const transcription = await transcribeFromUrl(audioUrl);
    const transcript = transcription.transcript;

    if (!transcript || transcript.trim().length === 0) {
      await voiceRepository.update(workspaceId, memoId, {
        transcript: '',
        title: 'No speech detected',
        status: 'complete',
        audioDurationSeconds: transcription.durationSeconds,
      });
      return;
    }

    // Extract insights with Sonnet
    const insights = await voiceExtractionService.extractInsights(workspaceId, transcript, dealId);

    // Generate title from first 60 chars of transcript
    const title = transcript.slice(0, 60).replace(/\s+/g, ' ').trim() + (transcript.length > 60 ? '...' : '');

    await voiceRepository.update(workspaceId, memoId, {
      transcript,
      title,
      insights,
      status: 'complete',
      audioDurationSeconds: transcription.durationSeconds,
    });

    logger.info('Voice memo processed successfully', { memoId, workspaceId });
  },

  async getById(ctx: AuthContext, memoId: string): Promise<VoiceMemoRecord & { audioUrl?: string }> {
    const memo = await voiceRepository.getById(ctx.workspaceId, memoId);
    if (!memo) throw new NotFoundError('Voice memo not found');

    let audioUrl: string | undefined;
    if (memo.audioS3Key) {
      audioUrl = await getSignedDownloadUrl(memo.audioS3Key).catch(() => undefined);
    }

    return { ...memo, audioUrl };
  },

  async listByDeal(ctx: AuthContext, dealId: string, limit: number): Promise<VoiceMemoRecord[]> {
    return voiceRepository.listByDeal(ctx.workspaceId, dealId, limit);
  },

  async list(ctx: AuthContext, limit: number, cursor?: string): Promise<{ memos: VoiceMemoRecord[]; nextCursor?: string }> {
    return voiceRepository.listByWorkspace(ctx.workspaceId, limit, cursor);
  },

  async update(ctx: AuthContext, memoId: string, input: UpdateMemoInput): Promise<void> {
    const memo = await voiceRepository.getById(ctx.workspaceId, memoId);
    if (!memo) throw new NotFoundError('Voice memo not found');

    const fields: Parameters<typeof voiceRepository.update>[2] = {};
    if (input.transcript !== undefined) fields.transcript = input.transcript;
    if (input.dealId !== undefined) fields.dealId = input.dealId ?? undefined;

    await voiceRepository.update(ctx.workspaceId, memoId, fields);
  },

  async deleteMemo(ctx: AuthContext, memoId: string): Promise<void> {
    const memo = await voiceRepository.getById(ctx.workspaceId, memoId);
    if (!memo) throw new NotFoundError('Voice memo not found');

    // Delete audio from S3
    if (memo.audioS3Key) {
      await deleteObject(memo.audioS3Key).catch((err) =>
        logger.warn('Failed to delete voice memo audio from S3', { err, memoId }),
      );
    }

    await voiceRepository.delete(ctx.workspaceId, memoId);
    logger.info('Voice memo deleted', { memoId, workspaceId: ctx.workspaceId });
  },
};
