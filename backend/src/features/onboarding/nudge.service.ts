import { QueryCommand, PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { sesService } from '@/lib/ses';
import type { UserRecord } from '@/features/auth/auth.types';

/**
 * Onboarding nudge service (Fix 5.6)
 *
 * Sends automated reminder emails at 24h, 48h, and 72h for users who abandon
 * onboarding mid-flow. Runs as part of the hourly scheduled Lambda.
 *
 * DynamoDB key pattern for nudge tracking:
 *   PK: NUDGE#<userId>   SK: ONBOARDING
 *   Fields: lastNudgeAt (ISO), nudgeCount (number), createdAt (ISO)
 *
 * Logic:
 *   1. Scan all USER# records where onboardingStep < MAX_STEP and
 *      onboardingCompletedAt is absent.
 *   2. For each user, check if enough time has passed since account creation
 *      (24h for first nudge, 48h for second, 72h for third).
 *   3. Check the nudge tracking record to avoid duplicate sends.
 *   4. Send the email and update the nudge tracking record.
 */

const MAX_STEP = 6;
const MAX_NUDGES = 3;

// Nudge intervals in milliseconds from account creation
const NUDGE_INTERVALS_MS = [
  24 * 3600 * 1000,  // 24h — first nudge
  48 * 3600 * 1000,  // 48h — second nudge
  72 * 3600 * 1000,  // 72h — third nudge
];

interface NudgeRecord {
  nudgeCount: number;
  lastNudgeAt: string;
}

async function getNudgeRecord(userId: string): Promise<NudgeRecord | null> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `NUDGE#${userId}`, SK: 'ONBOARDING' },
    }),
  );
  if (!result.Item) return null;
  return {
    nudgeCount: (result.Item.nudgeCount as number) ?? 0,
    lastNudgeAt: (result.Item.lastNudgeAt as string) ?? '',
  };
}

async function upsertNudgeRecord(userId: string, nudgeCount: number): Promise<void> {
  const now = new Date().toISOString();
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: `NUDGE#${userId}`,
        SK: 'ONBOARDING',
        nudgeCount,
        lastNudgeAt: now,
        updatedAt: now,
        // Auto-expire after 30 days — no longer needed
        ttl: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
      },
    }),
  );
}

/**
 * Find users with incomplete onboarding.
 * Uses a Scan with FilterExpression — acceptable because we only scan USER#
 * profiles and this runs hourly in a scheduled Lambda (not in hot paths).
 */
async function findIncompleteOnboardingUsers(): Promise<UserRecord[]> {
  const users: UserRecord[] = [];
  let exclusiveStartKey: Record<string, unknown> | undefined;

  do {
    const result = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        // We need a scan here because users span many partitions.
        // To limit scope, we use a FilterExpression on the scan.
        // However, DynamoDB Query requires a partition key.
        // Since all users have PK=USER#<id>, SK=PROFILE, we'll use a scan approach.
        // Actually, we use the GSI5 (EMAIL# index) which holds all user profiles.
        // Alternative: We iterate workspace members (already done in scheduled handler).
        // Best approach: Accept UserRecord[] from caller who already has member list.
        IndexName: 'GSI5',
        KeyConditionExpression: 'GSI5SK = :sk',
        FilterExpression:
          '(attribute_not_exists(onboardingCompletedAt) OR onboardingCompletedAt = :empty) AND (attribute_not_exists(onboardingStep) OR onboardingStep < :maxStep)',
        ExpressionAttributeValues: {
          ':sk': 'PROFILE',
          ':maxStep': MAX_STEP,
          ':empty': '',
        },
        ExclusiveStartKey: exclusiveStartKey,
      }),
    );
    users.push(...((result.Items ?? []) as UserRecord[]));
    exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
  } while (exclusiveStartKey);

  return users;
}

/**
 * Process a single user for nudge eligibility.
 * Returns true if a nudge was sent.
 */
async function processUserNudge(user: UserRecord): Promise<boolean> {
  const now = Date.now();
  const createdAtMs = new Date(user.createdAt).getTime();
  const accountAgeMs = now - createdAtMs;

  // Get existing nudge record
  const nudgeRecord = await getNudgeRecord(user.userId);
  const nudgesSent = nudgeRecord?.nudgeCount ?? 0;

  // Already sent max nudges
  if (nudgesSent >= MAX_NUDGES) return false;

  // Check if enough time has passed for the next nudge
  const requiredAgeMs = NUDGE_INTERVALS_MS[nudgesSent];
  if (!requiredAgeMs || accountAgeMs < requiredAgeMs) return false;

  // Prevent sending too frequently (at least 20h between nudges)
  if (nudgeRecord?.lastNudgeAt) {
    const lastNudgeMs = new Date(nudgeRecord.lastNudgeAt).getTime();
    if (now - lastNudgeMs < 20 * 3600 * 1000) return false;
  }

  try {
    const html = sesService.templates.onboardingNudge({
      name: user.name,
      step: user.onboardingStep ?? 0,
    });

    await sesService.sendEmail({
      to: user.email,
      subject: 'Finish setting up Salesler',
      html,
    });

    await upsertNudgeRecord(user.userId, nudgesSent + 1);

    logger.info('Onboarding nudge sent', {
      userId: user.userId,
      nudgeNumber: nudgesSent + 1,
      onboardingStep: user.onboardingStep ?? 0,
    });

    return true;
  } catch (err) {
    logger.warn('Failed to send onboarding nudge', {
      userId: user.userId,
      error: err,
    });
    return false;
  }
}

export const nudgeService = {
  /**
   * Process onboarding nudges for all users with incomplete onboarding.
   * Called from the hourly scheduled Lambda.
   */
  async processOnboardingNudges(): Promise<{ sent: number; checked: number }> {
    const users = await findIncompleteOnboardingUsers();
    let sent = 0;

    for (const user of users) {
      const didSend = await processUserNudge(user);
      if (didSend) sent++;
    }

    logger.info('Onboarding nudges processed', { checked: users.length, sent });
    return { sent, checked: users.length };
  },

  /**
   * Process nudges for a specific list of users (called from workspace-scoped loop).
   * More efficient than a full scan when we already have the member list.
   */
  async processNudgesForUsers(users: UserRecord[]): Promise<number> {
    let sent = 0;
    for (const user of users) {
      // Skip users who completed onboarding
      if (user.onboardingCompletedAt || (user.onboardingStep ?? 0) >= MAX_STEP) continue;
      const didSend = await processUserNudge(user);
      if (didSend) sent++;
    }
    return sent;
  },
};
