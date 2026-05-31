import { logger } from '@/lib/logger';
import { ValidationError } from '@/lib/errors';
import { userRepository } from '@/features/auth/auth.repository';

const MAX_STEP = 4;

export const onboardingService = {
  async getProgress(userId: string): Promise<{
    step: number;
    completed: boolean;
    completedAt: string | null;
  }> {
    const user = await userRepository.getById(userId);
    if (!user) throw new ValidationError('User not found');

    return {
      step: user.onboardingStep ?? 0,
      completed: (user.onboardingStep ?? 0) >= MAX_STEP,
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
};
