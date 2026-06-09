import { PutCommand, GetCommand, UpdateCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';

/**
 * Onboarding Analytics Service (Fixes 5.7 + 5.8)
 *
 * 5.7 — "Aha Moment" tracking:
 *   Records the first occurrence of key milestone events per user:
 *   - first_deal_created
 *   - first_email_sent
 *   - first_proposal_sent
 *   - first_contact_created
 *   DDB key: PK=USER#<userId>, SK=AHA_MOMENT#<event>
 *
 * 5.8 — Onboarding step analytics:
 *   Records timestamps when a user enters each onboarding step.
 *   Allows computing time-per-step, completion rates, and drop-off.
 *   DDB key: PK=USER#<userId>, SK=ONBOARDING_STEP#<step>
 */

// ── 5.7: Aha Moment Tracking ───────────────────────────────────────────

export type AhaMomentEvent =
  | 'first_deal_created'
  | 'first_email_sent'
  | 'first_proposal_sent'
  | 'first_contact_created';

interface AhaMomentRecord {
  userId: string;
  event: AhaMomentEvent;
  occurredAt: string;
  metadata?: Record<string, unknown>;
}

// ── 5.8: Onboarding Step Analytics ──────────────────────────────────────

interface StepAnalyticsRecord {
  userId: string;
  workspaceId: string;
  step: number;
  enteredAt: string;
  completedAt?: string;
  durationMs?: number; // time spent on this step
}

export const onboardingAnalyticsService = {
  // ─────────────────────────────────────────────────────────────────────
  // 5.7: Aha Moment
  // ─────────────────────────────────────────────────────────────────────

  /**
   * Record an "aha moment" event for a user. Idempotent — only the first
   * occurrence is stored (uses ConditionExpression).
   */
  async recordAhaMoment(
    userId: string,
    event: AhaMomentEvent,
    metadata?: Record<string, unknown>,
  ): Promise<boolean> {
    const now = new Date().toISOString();

    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: {
            PK: `USER#${userId}`,
            SK: `AHA_MOMENT#${event}`,
            userId,
            event,
            occurredAt: now,
            metadata,
            // Auto-expire after 2 years (for data hygiene)
            ttl: Math.floor(Date.now() / 1000) + 730 * 24 * 3600,
          },
          // Only write if this event hasn't been recorded yet
          ConditionExpression: 'attribute_not_exists(PK)',
        }),
      );

      logger.info('Aha moment recorded', { userId, event });
      return true;
    } catch (err) {
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
        // Already recorded — that's fine
        return false;
      }
      logger.warn('Failed to record aha moment', { userId, event, error: err });
      return false;
    }
  },

  /**
   * Get all aha moments for a user.
   */
  async getAhaMoments(userId: string): Promise<AhaMomentRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'AHA_MOMENT#',
        },
      }),
    );
    return (result.Items ?? []) as AhaMomentRecord[];
  },

  // ─────────────────────────────────────────────────────────────────────
  // 5.8: Onboarding Step Analytics
  // ─────────────────────────────────────────────────────────────────────

  /**
   * Record when a user enters an onboarding step.
   * Called from onboardingService.advance().
   */
  async recordStepEntry(
    userId: string,
    workspaceId: string,
    step: number,
  ): Promise<void> {
    const now = new Date().toISOString();

    try {
      await ddb.send(
        new PutCommand({
          TableName: TABLE,
          Item: {
            PK: `USER#${userId}`,
            SK: `ONBOARDING_STEP#${step}`,
            userId,
            workspaceId,
            step,
            enteredAt: now,
            ttl: Math.floor(Date.now() / 1000) + 365 * 24 * 3600, // 1 year TTL
          },
          // Only write if not already recorded (idempotent)
          ConditionExpression: 'attribute_not_exists(PK)',
        }),
      );
    } catch (err) {
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
        return; // Already recorded
      }
      logger.warn('Failed to record step entry', { userId, step, error: err });
    }
  },

  /**
   * Record when a user completes a step (moves to next step).
   * Computes durationMs from enteredAt to now.
   */
  async recordStepCompletion(
    userId: string,
    step: number,
  ): Promise<void> {
    const now = new Date().toISOString();

    // Read the entry record to compute duration
    const entryResult = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `USER#${userId}`, SK: `ONBOARDING_STEP#${step}` },
      }),
    );

    const enteredAt = entryResult.Item?.enteredAt as string | undefined;
    const durationMs = enteredAt
      ? Date.now() - new Date(enteredAt).getTime()
      : undefined;

    try {
      await ddb.send(
        new UpdateCommand({
          TableName: TABLE,
          Key: { PK: `USER#${userId}`, SK: `ONBOARDING_STEP#${step}` },
          UpdateExpression: 'SET completedAt = :completedAt, durationMs = :durationMs',
          ExpressionAttributeValues: {
            ':completedAt': now,
            ':durationMs': durationMs ?? 0,
          },
        }),
      );
    } catch (err) {
      logger.warn('Failed to record step completion', { userId, step, error: err });
    }
  },

  /**
   * Get step analytics for a user (for progress display or admin dashboard).
   */
  async getStepAnalytics(userId: string): Promise<StepAnalyticsRecord[]> {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `USER#${userId}`,
          ':prefix': 'ONBOARDING_STEP#',
        },
      }),
    );
    return (result.Items ?? []) as StepAnalyticsRecord[];
  },

  /**
   * Get aggregated onboarding analytics for a workspace.
   * Returns step completion counts and average duration per step.
   * Used by admin dashboard.
   */
  async getWorkspaceOnboardingStats(
    _workspaceId: string,
    userIds: string[],
  ): Promise<{
    stepCompletionCounts: Record<number, number>;
    stepAvgDurationMs: Record<number, number>;
    totalUsers: number;
    completedUsers: number;
  }> {
    const stepCompletionCounts: Record<number, number> = {};
    const stepDurations: Record<number, number[]> = {};
    let completedUsers = 0;

    for (const userId of userIds) {
      const steps = await this.getStepAnalytics(userId);
      let maxCompletedStep = -1;

      for (const step of steps) {
        if (step.completedAt) {
          stepCompletionCounts[step.step] = (stepCompletionCounts[step.step] ?? 0) + 1;
          if (step.durationMs) {
            if (!stepDurations[step.step]) stepDurations[step.step] = [];
            stepDurations[step.step]!.push(step.durationMs);
          }
          if (step.step > maxCompletedStep) maxCompletedStep = step.step;
        }
      }

      // Consider a user "completed" if they've passed all steps
      if (maxCompletedStep >= 5) completedUsers++;
    }

    const stepAvgDurationMs: Record<number, number> = {};
    for (const [step, durations] of Object.entries(stepDurations)) {
      const sum = durations.reduce((a, b) => a + b, 0);
      stepAvgDurationMs[Number(step)] = Math.round(sum / durations.length);
    }

    return {
      stepCompletionCounts,
      stepAvgDurationMs,
      totalUsers: userIds.length,
      completedUsers,
    };
  },
};
