import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';
import { ddb, TABLE } from '@/lib/ddb';
import { TIER_LIMITS } from '@/constants';
import type { Tier } from '@/constants';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { generateBriefForUser } from '@/features/dashboard/brief.generator';
import { detectForWorkspace } from '@/features/dashboard/reminder.detector';
import { processDigests } from '@/features/notifications/digest.processor';
import { reconcileDodoSubscriptions } from '@/features/billing/dodoReconciliation';

export const handler = async (): Promise<void> => {
  logger.info('Scheduled job started');

  const workspaces = await workspaceRepository.listAll();
  logger.info(`Processing ${workspaces.length} workspaces`);

  // Process workspaces in parallel (M-38)
  await Promise.all(
    workspaces.map(async (workspace) => {
      try {
        const tier = workspace.tier as Tier;
        const limits = TIER_LIMITS[tier];

        // Reminders: solo/pro/team
        if (limits.reminders) {
          await detectForWorkspace(workspace.workspaceId);
        }

        // Brief generation: pro/team
        if (limits.brief) {
          const members = await membershipRepository.listByWorkspace(workspace.workspaceId);

          await Promise.all(
            members.map(async (member) => {
              try {
                const user = await userRepository.getById(member.userId);
                if (!user) return;
                if (user.briefEnabled === false) return;

                const userTimezone = user.timezone ?? 'UTC';
                const briefHour = user.briefHour ?? 6;

                // Check if current UTC hour matches the user's preferred brief hour in their timezone
                const userLocalHour = getHourInTimezone(userTimezone);
                if (userLocalHour !== briefHour) return;

                await generateBriefForUser(workspace.workspaceId, member.userId);
              } catch (err) {
                logger.error('Brief generation failed for user', {
                  workspaceId: workspace.workspaceId,
                  userId: member.userId,
                  error: err,
                });
              }
            }),
          );
        }
      } catch (err) {
        logger.error('Scheduled job failed for workspace', {
          workspaceId: workspace.workspaceId,
          error: err,
        });
      }
    }),
  );

  // Notification digest emails
  try {
    await processDigests(workspaces);
  } catch (err) {
    logger.error('Digest processing failed', { error: err });
  }

  // M-40: DDB-based last-reconciliation timestamp (replaces hour-based check)
  try {
    const shouldReconcile = await checkAndSetReconciliation('dodo_reconciliation', 24 * 3600 * 1000);
    if (shouldReconcile) {
      await reconcileDodoSubscriptions();
    }
  } catch (err) {
    logger.error('Dodo reconciliation failed', { error: err });
  }

  logger.info('Scheduled job completed');
};

/**
 * M-40: DDB-based reconciliation timestamp.
 * Returns true if enough time has elapsed since last run.
 * Atomically writes the new timestamp to prevent concurrent invocations.
 */
async function checkAndSetReconciliation(key: string, intervalMs: number): Promise<boolean> {
  const now = Date.now();

  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `SCHEDULED#${key}`, SK: 'LAST_RUN' },
    }),
  );

  const lastRun = (result.Item?.timestamp as number) ?? 0;
  if (now - lastRun < intervalMs) {
    logger.info(`Skipping ${key} — last run ${Math.round((now - lastRun) / 60000)}m ago`);
    return false;
  }

  // Write the new timestamp
  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        PK: `SCHEDULED#${key}`,
        SK: 'LAST_RUN',
        timestamp: now,
        updatedAt: new Date().toISOString(),
      },
    }),
  );

  return true;
}

function getHourInTimezone(timezone: string): number {
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const hourPart = parts.find((p) => p.type === 'hour');
    const hour = parseInt(hourPart?.value ?? '0', 10);
    // JS Intl can return 24 for midnight — normalize to 0
    return hour === 24 ? 0 : hour;
  } catch {
    return new Date().getUTCHours();
  }
}
