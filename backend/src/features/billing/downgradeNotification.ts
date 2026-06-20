import { logger } from '@/lib/logger';
import { env } from '@/lib/env';
import { PRICING } from '@/constants';
import type { Tier } from '@/constants';
import { sesService } from '@/lib/ses';
import { workspaceRepository } from '@/features/workspaces/workspace.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { PLANS } from './plans';

/**
 * Check if a downgrade from `fromTier` to `toTier` leaves the workspace
 * with more members than the new tier allows. If so, log a warning and
 * send an email to the workspace owner.
 *
 * Used by both Dodo webhook handlers and the scheduled downgrade job.
 * The tier change is always applied (Dodo is billing source of truth) —
 * this function is a notification side-effect, not a blocker.
 */
export async function notifyExcessMembersOnDowngrade(
  workspaceId: string,
  fromTier: Tier,
  toTier: Tier,
): Promise<void> {
  // Only Team tier can have more than 1 member
  if (fromTier !== 'team') return;

  const newLimit: number = toTier === 'team'
    ? PLANS.team.minimumSeats
    : (PRICING[toTier]?.user_limit ?? 1);

  const memberCount = await membershipRepository.countMembers(workspaceId);
  if (memberCount <= newLimit) return;

  logger.warn('Downgrade with excess members detected', {
    workspaceId, fromTier, toTier, memberCount, newLimit,
  });

  const workspace = await workspaceRepository.getById(workspaceId);
  if (!workspace?.ownerId) return;

  const owner = await userRepository.getById(workspace.ownerId);
  if (!owner?.email) return;

  const tierName = toTier.charAt(0).toUpperCase() + toTier.slice(1);
  const html = sesService.templates.downgradeExcessMembers({
    name: owner.name.split(' ')[0] ?? owner.name,
    newTier: tierName,
    seatLimit: newLimit,
    memberCount,
    excessCount: memberCount - newLimit,
    teamUrl: `${env.APP_URL}/settings/team`,
  });

  await sesService.sendEmail({
    to: owner.email,
    subject: `Your workspace was downgraded to ${tierName} — you have ${memberCount - newLimit} excess member(s)`,
    html,
  }).catch((err: unknown) => { logger.warn('Failed to send downgrade excess members email', { workspaceId, error: err }); });
}
