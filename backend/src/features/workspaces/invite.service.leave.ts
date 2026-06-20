import { logger } from '@/lib/logger';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';
import { reassignDealsToOwner } from './dealReassign';
import { membershipRepository } from './membership.repository';
import { workspaceRepository } from './workspace.repository';
import { userRepository } from '@/features/auth/auth.repository';
import type { AuthContext } from '@/features/auth/auth.types';

export const inviteServiceLeave = {
  /** G5: Allow non-sole-owner members to leave a workspace */
  async leave(
    ctx: AuthContext,
    workspaceId: string,
  ): Promise<void> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership) {
      throw new NotFoundError('You are not a member of this workspace');
    }

    // Sole owner cannot leave — must transfer ownership first
    if (membership.role === 'owner') {
      const members = await membershipRepository.listByWorkspace(workspaceId);
      const ownerCount = members.filter((m) => m.role === 'owner').length;
      if (ownerCount <= 1) {
        throw new ValidationError(
          'You are the only owner of this workspace. Transfer ownership or delete the workspace instead.',
        );
      }
    }

    // Reassign deals to workspace owner
    const workspace = await workspaceRepository.getById(workspaceId);
    const newOwnerId = workspace?.ownerId;
    if (newOwnerId && newOwnerId !== ctx.userId) {
      const newOwner = await userRepository.getById(newOwnerId);
      const dealsReassigned = await reassignDealsToOwner(workspaceId, ctx.userId, newOwnerId, newOwner?.name ?? 'Unknown');
      if (dealsReassigned > 0) {
        logger.info('Deals reassigned on member leave', { workspaceId, userId: ctx.userId, dealsReassigned });
      }
    }

    // Remove membership and revoke sessions
    await membershipRepository.remove(workspaceId, ctx.userId);
    const { sessionRepository } = await import('@/features/auth/session.repository');
    await sessionRepository.revokeAllForUser(ctx.userId);

    const user = await userRepository.getById(ctx.userId);
    auditLog(ctx, {
      eventType: 'member.left',
      entityType: 'member',
      entityId: ctx.userId,
      metadata: { userName: user?.name, userEmail: user?.email },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Member left workspace', { workspaceId, userId: ctx.userId });
  },
};
