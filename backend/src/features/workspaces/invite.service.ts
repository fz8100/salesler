import { randomBytes, createHash } from 'crypto';
import { ulid } from 'ulid';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { sesService } from '@/lib/ses';
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
  TierLimitError,
  ValidationError,
} from '@/lib/errors';
import { PRICING } from '@/constants';
import type { Tier } from '@/constants';
import { auditLog } from '@/features/audit/audit.service';
import { inviteRepository } from './invite.repository';
import { membershipRepository } from './membership.repository';
import { subscriptionRepository } from './subscription.repository';
import { workspaceRepository } from './workspace.repository';
import { userRepository } from '@/features/auth/auth.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { InviteRecord, MembershipRecord } from './workspace.types';
import type { CreateInviteInput } from './invite.schemas';

const INVITE_EXPIRY_DAYS = 7;

function generateInviteToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  return { token, tokenHash };
}

export const inviteService = {
  async create(
    ctx: AuthContext,
    workspaceId: string,
    input: CreateInviteInput,
  ): Promise<{ invite: InviteRecord; token: string }> {
    // Verify caller is owner of this workspace
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership || membership.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can invite members');
    }

    // Check if email is the inviter's own
    const inviter = await userRepository.getById(ctx.userId);
    if (inviter && inviter.email === input.email) {
      throw new ValidationError('You cannot invite yourself');
    }

    // Check if user is already a member
    const existingUser = await userRepository.getByEmail(input.email);
    if (existingUser) {
      const existingMembership = await membershipRepository.get(
        workspaceId,
        existingUser.userId,
      );
      if (existingMembership) {
        throw new ConflictError('This user is already a member of this workspace');
      }
    }

    // L-21: Filter to pending invites at DDB level
    const pendingInvites = await inviteRepository.listByWorkspace(workspaceId, { statusFilter: 'pending' });
    const pendingForEmail = pendingInvites.find(
      (inv) => inv.email === input.email,
    );
    if (pendingForEmail) {
      throw new ConflictError(
        'There is already a pending invite for this email. Cancel it first or resend.',
      );
    }

    // Check seat limit
    const sub = await subscriptionRepository.get(workspaceId);
    const tier = sub?.tier ?? 'free';
    const seatLimit = PRICING[tier as Tier]?.user_limit ?? 1;
    const currentMembers = await membershipRepository.countMembers(workspaceId);
    // Count pending invites towards seat limit
    const pendingCount = pendingInvites.length;

    // Team tier has unlimited users (null) but minimum 2 seats
    if (seatLimit !== null && currentMembers + pendingCount >= seatLimit) {
      throw new TierLimitError(
        `Your ${tier} plan allows ${seatLimit} seat(s). Upgrade to add more members.`,
      );
    }

    // Generate token and create invite
    const { token, tokenHash } = generateInviteToken();
    const inviteId = `inv_${ulid()}`;
    const now = new Date();
    const expiresAt = Math.floor(now.getTime() / 1000) + INVITE_EXPIRY_DAYS * 24 * 3600;

    const invite: InviteRecord = {
      inviteId,
      workspaceId,
      email: input.email,
      role: input.role ?? 'member',
      invitedBy: ctx.userId,
      tokenHash,
      status: 'pending',
      createdAt: now.toISOString(),
      expiresAt,
    };

    await inviteRepository.create(invite);

    // Send invite email
    const workspace = await workspaceRepository.getById(workspaceId);
    const inviterName = inviter?.name ?? 'A team member';
    const workspaceName = workspace?.name ?? 'a workspace';

    const inviteUrl = `${env.APP_URL}/invite/${token}`;
    const html = sesService.templates.teamInvite({
      inviterName,
      inviterEmail: inviter?.email ?? '',
      workspaceName,
      role: invite.role,
      inviteUrl,
      personalMessage: input.personalMessage,
    });

    await sesService.sendEmail({
      to: input.email,
      subject: `${inviterName} invited you to ${workspaceName} on Salesler`,
      html,
    });

    auditLog(ctx, {
      eventType: 'member.invited',
      entityType: 'invite',
      entityId: inviteId,
      metadata: { email: input.email, role: invite.role },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Invite created', { inviteId, workspaceId, email: input.email });
    return { invite, token };
  },

  async getByToken(
    token: string,
  ): Promise<{
    invite: InviteRecord;
    workspaceName: string;
    inviterName: string;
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

    const [workspace, inviter] = await Promise.all([
      workspaceRepository.getById(invite.workspaceId),
      userRepository.getById(invite.invitedBy),
    ]);

    return {
      invite,
      workspaceName: workspace?.name ?? 'Unknown workspace',
      inviterName: inviter?.name ?? 'A team member',
    };
  },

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

    // Recheck seat limit before adding
    const sub = await subscriptionRepository.get(invite.workspaceId);
    const tier = sub?.tier ?? 'free';
    const seatLimit = PRICING[tier as Tier]?.user_limit ?? 1;
    const currentMembers = await membershipRepository.countMembers(invite.workspaceId);

    // Team tier has unlimited users (null)
    if (seatLimit !== null && currentMembers >= seatLimit) {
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
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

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

  async listByWorkspace(
    ctx: AuthContext,
    workspaceId: string,
  ): Promise<InviteRecord[]> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership || membership.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can view invites');
    }

    return inviteRepository.listByWorkspace(workspaceId);
  },

  async cancel(
    ctx: AuthContext,
    workspaceId: string,
    inviteId: string,
  ): Promise<void> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership || membership.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can cancel invites');
    }

    const invite = await inviteRepository.getById(workspaceId, inviteId);
    if (!invite) {
      throw new NotFoundError('Invite not found');
    }

    if (invite.status !== 'pending') {
      throw new ValidationError('Only pending invites can be cancelled');
    }

    await inviteRepository.cancel(workspaceId, inviteId);

    auditLog(ctx, {
      eventType: 'member.invite_cancelled',
      entityType: 'invite',
      entityId: inviteId,
      metadata: { email: invite.email },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Invite cancelled', { inviteId, workspaceId });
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

    return {
      members,
      totalSeats: PRICING[tier as Tier]?.user_limit ?? 1,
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

    try {
      // Use conditional delete: if target is not an owner, unconditional delete is fine;
      // if target is an owner, the pre-check above ensures at least 2 owners exist.
      await membershipRepository.remove(workspaceId, targetUserId);
    } catch (err) {
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
        throw new ValidationError('Cannot remove the only owner of a workspace');
      }
      throw err;
    }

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
      },
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Member removed', { workspaceId, removedUserId: targetUserId });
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
    }).catch((err) => logger.warn('Failed to write audit log', { err }));

    logger.info('Member role updated', { workspaceId, targetUserId, role });
  },
};
