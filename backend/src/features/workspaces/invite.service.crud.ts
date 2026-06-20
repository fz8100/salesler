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
import { billingRepository } from '@/features/billing/billing.repository';
import { PLANS } from '@/features/billing/plans';
import { inviteRepository } from './invite.repository';
import { membershipRepository } from './membership.repository';
import { subscriptionRepository } from './subscription.repository';
import { workspaceRepository } from './workspace.repository';
import { userRepository } from '@/features/auth/auth.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { InviteRecord } from './workspace.types';
import type { CreateInviteInput } from './invite.schemas';

const INVITE_EXPIRY_DAYS = 7;

/**
 * Get the effective seat limit for a workspace, accounting for per-seat billing
 * on the Team tier. For Free/Solo, uses the static PRICING limit. For Team,
 * reads the actual purchased seat count from the billing subscription.
 * Returns null if unlimited, but Team always has a finite seat count per billing.
 */
export async function getEffectiveSeatLimit(workspaceId: string, tier: Tier): Promise<number> {
  if (tier === 'team') {
    const billingSub = await billingRepository.getSubscription(workspaceId);
    const seatsIncluded = billingSub?.seatsIncluded ?? 0;
    const seatsAddOn = billingSub?.seatsAddOn ?? 0;
    const totalPaidSeats = seatsIncluded + seatsAddOn;
    return Math.max(totalPaidSeats, PLANS.team.minimumSeats);
  }
  return PRICING[tier]?.user_limit ?? 1;
}

function generateInviteToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('hex');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  return { token, tokenHash };
}

export const inviteServiceCrud = {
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

    // Check seat limit — for Team tier, reads actual purchased seats from billing
    const tier = (await subscriptionRepository.get(workspaceId))?.tier ?? 'free';
    const seatLimit = await getEffectiveSeatLimit(workspaceId, tier as Tier);
    const currentMembers = await membershipRepository.countMembers(workspaceId);
    // Count pending invites towards seat limit
    const pendingCount = pendingInvites.length;

    if (currentMembers + pendingCount >= seatLimit) {
      throw new TierLimitError(
        `Your ${tier} plan allows ${seatLimit} seat(s). Upgrade to add more members.`,
        tier === 'team'
          ? { action: 'add_seat', seatPrice: PLANS.team.seatAddonMonthly, currentSeats: seatLimit }
          : undefined,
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
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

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
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Invite cancelled', { inviteId, workspaceId });
  },

  // G12: Resend invite — regenerate token and send fresh email
  async resend(
    ctx: AuthContext,
    workspaceId: string,
    inviteId: string,
  ): Promise<InviteRecord> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership || membership.role !== 'owner') {
      throw new AuthorizationError('Only workspace owners can resend invites');
    }

    const invite = await inviteRepository.getById(workspaceId, inviteId);
    if (!invite) {
      throw new NotFoundError('Invite not found');
    }
    if (invite.status !== 'pending') {
      throw new ValidationError('Only pending invites can be resent');
    }

    const { token, tokenHash } = generateInviteToken();
    const expiresAt = Math.floor(Date.now() / 1000) + INVITE_EXPIRY_DAYS * 24 * 3600;
    await inviteRepository.regenerateToken(workspaceId, inviteId, tokenHash, expiresAt);

    // Resend invite email with new token
    const workspace = await workspaceRepository.getById(workspaceId);
    const inviter = await userRepository.getById(ctx.userId);
    const inviterName = inviter?.name ?? 'A team member';
    const workspaceName = workspace?.name ?? 'a workspace';
    const inviteUrl = `${env.APP_URL}/invite/${token}`;

    await sesService.sendEmail({
      to: invite.email,
      subject: `${inviterName} invited you to ${workspaceName} on Salesler`,
      html: sesService.templates.teamInvite({
        inviterName,
        inviterEmail: inviter?.email ?? '',
        workspaceName,
        role: invite.role,
        inviteUrl,
      }),
    });

    const updated = await inviteRepository.getById(workspaceId, inviteId);
    if (!updated) throw new NotFoundError('Invite not found after regeneration');
    return updated;
  },
};
