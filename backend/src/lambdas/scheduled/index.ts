import { logger } from '@/lib/logger';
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

  for (const workspace of workspaces) {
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

        for (const member of members) {
          try {
            const user = await userRepository.getById(member.userId);
            if (!user) continue;
            if (user.briefEnabled === false) continue;

            const userTimezone = user.timezone ?? 'UTC';
            const briefHour = user.briefHour ?? 6;

            // Check if current UTC hour matches the user's preferred brief hour in their timezone
            const userLocalHour = getHourInTimezone(userTimezone);
            if (userLocalHour !== briefHour) continue;

            await generateBriefForUser(workspace.workspaceId, member.userId);
          } catch (err) {
            logger.error('Brief generation failed for user', {
              workspaceId: workspace.workspaceId,
              userId: member.userId,
              error: err,
            });
          }
        }
      }
    } catch (err) {
      logger.error('Scheduled job failed for workspace', {
        workspaceId: workspace.workspaceId,
        error: err,
      });
    }
  }

  // Notification digest emails
  try {
    await processDigests(workspaces);
  } catch (err) {
    logger.error('Digest processing failed', { error: err });
  }

  // Dodo billing reconciliation — run once daily near 2 AM UTC
  const utcHour = new Date().getUTCHours();
  if (utcHour === 2) {
    try {
      await reconcileDodoSubscriptions();
    } catch (err) {
      logger.error('Dodo reconciliation failed', { error: err });
    }
  }

  logger.info('Scheduled job completed');
};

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
    return parseInt(hourPart?.value ?? '0', 10);
  } catch {
    return new Date().getUTCHours();
  }
}
