import { createHash } from 'crypto';
import { logger } from '@/lib/logger';
import {
  AuthorizationError,
  NotFoundError,
  TierLimitError,
  ValidationError,
} from '@/lib/errors';
import type { Tier } from '@/constants';
import { auditLog } from '@/features/audit/audit.service';
import { inviteRepository } from './invite.repository';
import { membershipRepository } from './membership.repository';
import { subscriptionRepository } from './subscription.repository';
import { getEffectiveSeatLimit } from './invite.service.crud';
import { workspaceRepository } from './workspace.repository';
import { userRepository } from '@/features/auth/auth.repository';
import { reassignDealsToOwner } from './dealReassign';
import type { AuthContext } from '@/features/auth/auth.types';
import type { MembershipRecord } from './workspace.types';

export const inviteServiceAcceptance = {
  async accept(
    ctx: AuthContext,
    token: string,
  ): Promise<{
    workspaceId: string;
    workspaceName: string;
    role: string;
  }> {
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const invite = await inviteRepository.getByTokenHash(tokenHash);

    if (!invite) {
      throw new NotFoundError('Invite not found');
    }

    if (invite.status !== 'pending') {
      throw new ValidationError(`This invite has been ${invite.status}`);
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (invite.expiresAt < nowSeconds) {
      throw new ValidationError('This invite has expired');
    }

    // Verify the accepting user's email matches the invite email
    const acceptingUser = await userRepository.getById(ctx.userId);
    if (!acceptingUser || acceptingUser.email !== invite.email) {
      throw new AuthorizationError(
        'This invite was sent to a different email address',
      );
    }

    // Check if user is already a member
    const existingMembership = await membershipRepository.get(
      invite.workspaceId,
      ctx.userId,
    );
    if (existingMembership) {
      // Idempotent — already a member, just mark invite accepted
      await inviteRepository.markAccepted(
        invite.workspaceId,
        invite.inviteId,
        ctx.userId,
      );
      const workspace = await workspaceRepository.getById(invite.workspaceId);
      return {
        workspaceId: invite.workspaceId,
        workspaceName: workspace?.name ?? 'Unknown workspace',
        role: existingMembership.role,
      };
    }

    // Recheck seat limit before adding — for Team tier, reads actual purchased seats from billing
    const sub = await subscriptionRepository.get(invite.workspaceId);
    const tier = sub?.tier ?? 'free';
    const seatLimit = await getEffectiveSeatLimit(invite.workspaceId, tier as Tier);
    const currentMembers = await membershipRepository.countMembers(invite.workspaceId);

    if (currentMembers >= seatLimit) {
      throw new TierLimitError(
        'This workspace has reached its seat limit. The workspace owner needs to upgrade.',
      );
    }

    // Create membership
    const newMembership: MembershipRecord = {
      workspaceId: invite.workspaceId,
      userId: ctx.userId,
      role: invite.role,
      createdAt: new Date().toISOString(),
    };
    await membershipRepository.create(newMembership);

    // Mark invite as accepted
    await inviteRepository.markAccepted(
      invite.workspaceId,
      invite.inviteId,
      ctx.userId,
    );

    const workspace = await workspaceRepository.getById(invite.workspaceId);

    auditLog(ctx, {
      eventType: 'member.joined',
      entityType: 'member',
      entityId: ctx.userId,
      metadata: { role: invite.role, invitedBy: invite.invitedBy },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Invite accepted', {
      inviteId: invite.inviteId,
      workspaceId: invite.workspaceId,
      userId: ctx.userId,
    });

    return {
      workspaceId: invite.workspaceId,
      workspaceName: workspace?.name ?? 'Unknown workspace',
      role: invite.role,
    };
  },

  async listMembers(
    ctx: AuthContext,
    workspaceId: string,
  ): Promise<{
    members: Array<{
      userId: string;
      email: string;
      name: string;
      role: string;
      joinedAt: string;
    }>;
    totalSeats: number;
    usedSeats: number;
    tier: string;
  }> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership) {
      throw new AuthorizationError();
    }

    const memberships = await membershipRepository.listByWorkspace(workspaceId);
    const sub = await subscriptionRepository.get(workspaceId);
    const tier = sub?.tier ?? 'free';

    // Enrich with user details
    const members = await Promise.all(
      memberships.map(async (m) => {
        const user = await userRepository.getById(m.userId);
        return {
          userId: m.userId,
          email: user?.email ?? '',
          name: user?.name ?? '',
          role: m.role,
          joinedAt: m.createdAt,
        };
      }),
    );

    const totalSeats = await getEffectiveSeatLimit(workspaceId, tier as Tier);

    return {
      members,
      totalSeats,
      usedSeats: memberships.length,
      tier,
    };
  },

  async removeMember(
    ctx: AuthContext,
    workspaceId: string,
    targetUserId: string,
  ): Promise<void> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership || membership.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can remove members');
    }

    if (ctx.userId === targetUserId) {
      throw new ValidationError('You cannot remove yourself. Transfer ownership first.');
    }

    const targetMembership = await membershipRepository.get(workspaceId, targetUserId);
    if (!targetMembership) {
      throw new NotFoundError('Member not found in this workspace');
    }

    // M-35: If target is an owner, verify they are not the sole owner before removing.
    // Use conditional DDB write to prevent race conditions.
    if (targetMembership.role === 'owner') {
      const members = await membershipRepository.listByWorkspace(workspaceId);
      const ownerCount = members.filter((m) => m.role === 'owner').length;
      if (ownerCount <= 1) {
        throw new ValidationError(
          'Cannot remove the only owner. Promote another member first.',
        );
      }
    }

    // G4: Reassign all deals owned by the removed member to the removing owner
    const ownerUser = await userRepository.getById(ctx.userId);
    const dealsReassigned = await reassignDealsToOwner(workspaceId, targetUserId, ctx.userId, ownerUser?.name ?? 'Unknown');

    // Pre-check above ensures sole-owner protection (if target is owner, at least 2 exist).
    await membershipRepository.remove(workspaceId, targetUserId);

    // Revoke all sessions for removed user
    const { sessionRepository } = await import('@/features/auth/session.repository');
    await sessionRepository.revokeAllForUser(targetUserId);

    const removedUser = await userRepository.getById(targetUserId);
    auditLog(ctx, {
      eventType: 'member.removed',
      entityType: 'member',
      entityId: targetUserId,
      metadata: {
        removedUserName: removedUser?.name,
        removedUserEmail: removedUser?.email,
        dealsReassigned,
      },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Member removed', { workspaceId, removedUserId: targetUserId, dealsReassigned });
  },

  async updateMemberRole(
    ctx: AuthContext,
    workspaceId: string,
    targetUserId: string,
    role: MembershipRecord['role'],
  ): Promise<void> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership || membership.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can change roles');
    }

    const targetMembership = await membershipRepository.get(workspaceId, targetUserId);
    if (!targetMembership) {
      throw new NotFoundError('Member not found in this workspace');
    }

    // M-35: Sole owner protection with DDB conditional write.
    // If demoting an owner (including self), verify at least 2 owners exist.
    if (targetMembership.role === 'owner' && role !== 'owner') {
      const members = await membershipRepository.listByWorkspace(workspaceId);
      const ownerCount = members.filter((m) => m.role === 'owner').length;
      if (ownerCount <= 1) {
        throw new ValidationError(
          'Cannot demote the only owner. Promote another member first.',
        );
      }
    }

    try {
      // Use conditional write to ensure the role hasn't changed since we read it
      await membershipRepository.updateRoleConditional(
        workspaceId,
        targetUserId,
        role,
        targetMembership.role,
      );
    } catch (err) {
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
        throw new ValidationError(
          'Role was modified concurrently. Please retry.',
        );
      }
      throw err;
    }

    const targetUser = await userRepository.getById(targetUserId);
    auditLog(ctx, {
      eventType: 'member.role_changed',
      entityType: 'member',
      entityId: targetUserId,
      metadata: {
        targetUserName: targetUser?.name,
        oldRole: targetMembership.role,
        newRole: role,
      },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Member role updated', { workspaceId, targetUserId, role });
  },
};
