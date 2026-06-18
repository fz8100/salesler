import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { ValidationError } from '@/lib/errors';
import { publishEvent, publishRealtimeEvent } from '@/lib/eventbridge';
import { userRepository } from '@/features/auth/auth.repository';
import { onboardingAnalyticsService } from './analytics.service';

const MAX_STEP = 6;

export const onboardingService = {
  async getProgress(userId: string): Promise<{
    step: number;
    completed: boolean;
    completedAt: string | null;
  }> {
    const user = await userRepository.getById(userId);
    if (!user) throw new ValidationError('User not found');

    const step = user.onboardingStep ?? 0;

    // Fix 5.8: Record initial step entry (fire-and-forget, idempotent)
    onboardingAnalyticsService
      .recordStepEntry(userId, user.lastWorkspaceId ?? '', step)
      .catch((err: unknown) => { logger.warn('Failed to record initial step entry', { err }); });

    return {
      step,
      completed: step >= MAX_STEP,
      completedAt: user.onboardingCompletedAt ?? null,
    };
  },

  async advance(userId: string): Promise<{
    step: number;
    completed: boolean;
  }> {
    const user = await userRepository.getById(userId);
    if (!user) throw new ValidationError('User not found');

    const currentStep = user.onboardingStep ?? 0;

    if (currentStep >= MAX_STEP) {
      // Already completed — idempotent
      return { step: currentStep, completed: true };
    }

    const nextStep = currentStep + 1;
    const isComplete = nextStep >= MAX_STEP;
    const now = new Date().toISOString();

    await userRepository.update(userId, {
      onboardingStep: nextStep,
      ...(isComplete ? { onboardingCompletedAt: now } : {}),
      updatedAt: now,
    });

    // Fix 5.8: Record step analytics (fire-and-forget)
    const workspaceId = user.lastWorkspaceId ?? '';
    onboardingAnalyticsService
      .recordStepCompletion(userId, currentStep)
      .catch((err: unknown) => { logger.warn('Failed to record step completion analytics', { err }); });
    onboardingAnalyticsService
      .recordStepEntry(userId, workspaceId, nextStep)
      .catch((err: unknown) => { logger.warn('Failed to record step entry analytics', { err }); });

    logger.info('Onboarding advanced', { userId, from: currentStep, to: nextStep });

    return { step: nextStep, completed: isComplete };
  },

  async complete(userId: string): Promise<{
    completedAt: string;
  }> {
    const user = await userRepository.getById(userId);
    if (!user) throw new ValidationError('User not found');

    if (user.onboardingCompletedAt) {
      // Already completed — idempotent
      return { completedAt: user.onboardingCompletedAt };
    }

    const now = new Date().toISOString();

    await userRepository.update(userId, {
      onboardingStep: MAX_STEP,
      onboardingCompletedAt: now,
      updatedAt: now,
    });

    logger.info('Onboarding completed', { userId });

    return { completedAt: now };
  },

  async startSync(userId: string, workspaceId: string): Promise<{ status: string }> {
    // Broadcast sync started event via WebSocket
    await publishRealtimeEvent([`workspace:${workspaceId}`, `user:${userId}`], {
      type: 'sync:started',
      workspaceId,
      userId,
    });

    // Trigger background email batch classification via EventBridge
    await publishEvent('email.batch_classify', {
      workspaceId,
      trigger: 'onboarding',
    });

    logger.info('Onboarding sync started', { userId, workspaceId });
    return { status: 'started' };
  },

  async submitFeedback(
    userId: string,
    workspaceId: string,
    input: { rating: number; comment?: string },
  ): Promise<void> {
    const now = new Date().toISOString();
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `WS#${workspaceId}`,
          SK: `ONBOARDING_FEEDBACK#${userId}`,
          userId,
          workspaceId,
          rating: input.rating,
          comment: input.comment,
          createdAt: now,
        },
      }),
    );
    logger.info('Onboarding feedback submitted', { userId, rating: input.rating });
  },
};
