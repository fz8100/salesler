import { ulid } from 'ulid';
import argon2 from 'argon2';
import { env } from '@/lib/env';
import { signAccessToken } from '@/lib/jwt';
import { logger } from '@/lib/logger';
import { AuthorizationError, NotFoundError, AuthenticationError, TierLimitError } from '@/lib/errors';
import { getEffectiveLimit } from '@/constants';
import type { Tier } from '@/constants';
import { auditLog } from '@/features/audit/audit.service';
import { userRepository } from '@/features/auth/auth.repository';
import { stagesRepository } from '@/features/deals/stages.repository';
import { workspaceRepository } from './workspace.repository';
import { membershipRepository } from './membership.repository';
import { subscriptionRepository } from './subscription.repository';
import type { AuthContext } from '@/features/auth/auth.types';
import type { WorkspaceRecord, WorkspaceWithRole } from './workspace.types';
import type { CreateWorkspaceInput, UpdateWorkspaceInput } from './workspace.schemas';

export const workspaceService = {
  async create(ctx: AuthContext, input: CreateWorkspaceInput): Promise<WorkspaceRecord> {
    // Enforce workspace count limit (Free: 1, Solo: 1, Team: 3)
    const workspaceLimit = getEffectiveLimit(ctx.tier as Tier, 'workspaces');
    if (workspaceLimit !== null) {
      const userWorkspaces = await membershipRepository.listByUser(ctx.userId);
      if (userWorkspaces.length >= workspaceLimit) {
        throw new TierLimitError(
          `Your ${ctx.tier} plan allows ${workspaceLimit} workspace${workspaceLimit === 1 ? '' : 's'}. Upgrade to create more.`,
        );
      }
    }

    const workspaceId = `ws_${ulid()}`;
    const now = new Date().toISOString();

    const workspace: WorkspaceRecord = {
      workspaceId,
      name: input.name.trim(),
      ownerId: ctx.userId,
      tier: 'free',
      createdAt: now,
      updatedAt: now,
    };

    await workspaceRepository.create(workspace);

    await membershipRepository.create({
      workspaceId,
      userId: ctx.userId,
      role: 'owner',
      createdAt: now,
    });

    await subscriptionRepository.create({
      workspaceId,
      tier: 'free',
      status: 'active',
      createdAt: now,
    });

    // Create default pipeline stages
    await stagesRepository.ensureDefaults(workspaceId);

    auditLog(ctx, {
      eventType: 'workspace.created',
      entityType: 'workspace',
      entityId: workspaceId,
      metadata: { workspaceName: input.name.trim() },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Workspace created', { workspaceId, userId: ctx.userId });
    return workspace;
  },

  async get(ctx: AuthContext, workspaceId: string): Promise<WorkspaceRecord> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership) throw new AuthorizationError();

    const workspace = await workspaceRepository.getById(workspaceId);
    if (!workspace || workspace.deletedAt) throw new NotFoundError('Workspace not found');

    return workspace;
  },

  async update(ctx: AuthContext, workspaceId: string, input: UpdateWorkspaceInput): Promise<void> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership || membership.role !== 'owner') {
      throw new AuthorizationError('Only workspace owner can update settings');
    }

    await workspaceRepository.update(workspaceId, {
      ...input,
      updatedAt: new Date().toISOString(),
    });

    auditLog(ctx, {
      eventType: 'workspace.settings_updated',
      entityType: 'workspace',
      entityId: workspaceId,
      metadata: { fieldsChanged: Object.keys(input) },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Workspace updated', { workspaceId, userId: ctx.userId });
  },

  async delete(ctx: AuthContext, workspaceId: string, password: string): Promise<void> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership || membership.role !== 'owner') {
      throw new AuthorizationError('Only workspace owner can delete workspace');
    }

    // Verify password before destructive action
    const user = await userRepository.getById(ctx.userId);
    if (!user) throw new AuthenticationError();
    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw new AuthenticationError('Password incorrect');

    // Soft delete — 30-day recovery window
    await workspaceRepository.update(workspaceId, {
      deletedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Cancel any active Dodo subscription
    try {
      const { billingRepository } = await import('@/features/billing/billing.repository');
      const sub = await billingRepository.getSubscription(workspaceId);
      if (sub?.dodoSubscriptionId && sub.status === 'active') {
        const { dodoClient } = await import('@/lib/dodo');
        await dodoClient.subscriptions.update(sub.dodoSubscriptionId, { status: 'cancelled' });
        await billingRepository.updateSubscription(workspaceId, {
          cancelAtPeriodEnd: true,
        });
      }
    } catch (err) {
      logger.warn('Failed to cancel subscription on workspace deletion', { workspaceId, err });
    }

    // Disconnect integrations
    try {
      const { integrationRepository } = await import('@/features/integrations/integration.repository');
      const integrations = await integrationRepository.listByWorkspace(workspaceId);
      for (const integration of integrations) {
        await integrationRepository.markDisconnected(
          workspaceId,
          integration.type,
          integration.userId,
          integration.email,
        );
      }
    } catch (err) {
      logger.warn('Failed to disconnect integrations on workspace deletion', { workspaceId, err });
    }

    // Revoke all member sessions
    try {
      const { sessionRepository } = await import('@/features/auth/session.repository');
      const members = await membershipRepository.listByWorkspace(workspaceId);
      await Promise.all(
        members.map((m) => sessionRepository.revokeAllForUser(m.userId)),
      );
    } catch (err) {
      logger.warn('Failed to revoke sessions on workspace deletion', { workspaceId, err });
    }

    const wsRecord = await workspaceRepository.getById(workspaceId);
    auditLog(ctx, {
      eventType: 'workspace.deleted',
      entityType: 'workspace',
      entityId: workspaceId,
      metadata: { workspaceName: wsRecord?.name },
    }).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

    logger.info('Workspace soft-deleted', { workspaceId, userId: ctx.userId });
  },

  async listForUser(userId: string): Promise<WorkspaceWithRole[]> {
    const memberships = await membershipRepository.listByUser(userId);

    // Enrich with workspace names and subscription tiers
    const results: WorkspaceWithRole[] = [];
    for (const m of memberships) {
      const [ws, sub] = await Promise.all([
        workspaceRepository.getById(m.workspaceId),
        subscriptionRepository.get(m.workspaceId),
      ]);
      if (ws && !ws.deletedAt) {
        results.push({
          workspaceId: m.workspaceId,
          name: ws.name,
          role: m.role,
          tier: sub?.tier ?? 'free',
        });
      }
    }
    return results;
  },

  async switchWorkspace(
    ctx: AuthContext,
    workspaceId: string,
  ): Promise<{ accessToken: string; expiresIn: number }> {
    const membership = await membershipRepository.get(workspaceId, ctx.userId);
    if (!membership) throw new AuthorizationError();

    const sub = await subscriptionRepository.get(workspaceId);
    const isSuperAdmin = env.SUPERADMIN_USER_IDS.includes(ctx.userId);

    // Update user's lastWorkspaceId
    const { userRepository } = await import('@/features/auth/auth.repository');
    await userRepository.update(ctx.userId, {
      lastWorkspaceId: workspaceId,
      updatedAt: new Date().toISOString(),
    });

    const accessToken = signAccessToken({
      sub: ctx.userId,
      ws: workspaceId,
      role: membership.role,
      tier: sub?.tier ?? 'free',
      sid: ctx.sessionId,
      ...(isSuperAdmin ? { sa: true as const } : {}),
    });

    return { accessToken, expiresIn: 900 };
  },
};
