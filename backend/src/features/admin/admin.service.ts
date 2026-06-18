import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { NotFoundError } from '@/lib/errors';
import { EventBridgeClient, DescribeEventBusCommand } from '@aws-sdk/client-eventbridge';
import { SESClient, GetSendQuotaCommand } from '@aws-sdk/client-ses';
import { auditLog } from '@/features/audit/audit.service';
import { userRepository } from '@/features/auth/auth.repository';
import { membershipRepository } from '@/features/workspaces/membership.repository';
import { adminRepository } from './admin.repository';
import { adminActions } from './admin.actions';
import type { AuthContext } from '@/features/auth/auth.types';
import type {
  AdminOverview,
  AdminWorkspaceListItem,
  AdminWorkspaceDetail,
  AdminUserListItem,
  AdminUserDetail,
  AdminSystemInfo,
  AdminHealthCheck,
} from './admin.types';

export const adminService = {
  async getOverview(_ctx: AuthContext): Promise<AdminOverview> {
    const [wsResult, userResult, aggregates, auditResult] = await Promise.all([
      adminRepository.listWorkspaces({ limit: 1000 }),
      adminRepository.listUsers({ limit: 5000 }),
      adminRepository.getDailyAggregates(7),
      adminRepository.listGlobalAudit({ limit: 50 }),
    ]);

    const workspaces = wsResult.items;
    const users = userResult.items;
    const now = Math.floor(Date.now() / 1000);
    const oneDayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

    const byTier = { free: 0, solo: 0, team: 0 };
    let suspended = 0;
    for (const w of workspaces) {
      const t = w.tier ?? 'free';
      if (t in byTier) byTier[t as keyof typeof byTier]++;
      if (w.suspendedAt) suspended++;
    }

    const locked = users.filter((u) => u.lockedUntil && u.lockedUntil > now).length;
    const verified = users.filter((u) => u.emailVerified).length;
    const recentSignups = aggregates.map((a) => ({ date: a.date, count: a.signupsCount }));

    // Pending issues: unverified users older than 24h
    const pendingVerifications = users.filter((u) => !u.emailVerified && u.createdAt < oneDayAgo).length;
    const pendingIssues = pendingVerifications > 0
      ? [{ type: 'unverified_users', count: pendingVerifications, link: '/admin/users?verified=false' }]
      : [];

    // Recent activity: last 50 high-priority admin events
    const recentActivity = auditResult.items.slice(0, 50);

    return {
      workspaces: { total: workspaces.length, active: workspaces.length - suspended, suspended, byTier },
      users: { total: users.length, verified, unverified: users.length - verified, lockedNow: locked },
      mrrEstimate: 0,
      pendingIssues,
      recentSignups,
      recentActivity,
    };
  },

  async listWorkspaces(
    _ctx: AuthContext,
    opts: { limit: number; cursor?: string; tier?: string; status?: string; q?: string },
  ): Promise<{ items: AdminWorkspaceListItem[]; cursor?: string }> {
    const { items, cursor } = await adminRepository.listWorkspaces(opts);

    const enriched: AdminWorkspaceListItem[] = await Promise.all(
      items.map(async (w) => {
        const members = await membershipRepository.listByWorkspace(w.workspaceId);
        const owner = members.find((m) => m.role === 'owner');
        let ownerEmail = '';
        if (owner) {
          const ownerUser = await userRepository.getById(owner.userId);
          ownerEmail = ownerUser?.email ?? '';
        }
        return {
          workspaceId: w.workspaceId, name: w.name, ownerEmail, tier: w.tier,
          status: 'suspendedAt' in w ? 'suspended' as const : 'active' as const,
          memberCount: members.length, createdAt: w.createdAt,
        };
      }),
    );
    return { items: enriched, cursor };
  },

  async getWorkspaceDetail(ctx: AuthContext, workspaceId: string): Promise<AdminWorkspaceDetail> {
    const ws = await adminRepository.getWorkspace(workspaceId);
    if (!ws) throw new NotFoundError('Workspace not found');

    const members = await membershipRepository.listByWorkspace(workspaceId);
    const ownerMember = members.find((m) => m.role === 'owner');
    const ownerUser = ownerMember ? await userRepository.getById(ownerMember.userId) : null;

    const enrichedMembers = await Promise.all(
      members.map(async (m) => {
        const u = await userRepository.getById(m.userId);
        return { userId: m.userId, email: u?.email ?? '', name: u?.name ?? '', role: m.role, createdAt: m.createdAt };
      }),
    );

    const { items: recentAudit } = await adminRepository.listGlobalAudit({ limit: 50, workspace: workspaceId });
    auditLog(ctx, { eventType: 'admin.workspace_viewed', entityType: 'workspace', entityId: workspaceId, metadata: { actorType: 'superadmin' } }).catch((err: unknown) => { logger.warn('Failed to write audit log', { error: (err as Error).message }); });

    return {
      workspace: {
        workspaceId: ws.workspaceId, name: ws.name, tier: ws.tier,
        status: ws.suspendedAt ? 'suspended' : 'active',
        suspendedAt: ws.suspendedAt,
        suspendedBy: ws.suspendedBy,
        suspendReason: ws.suspendReason,
        createdAt: ws.createdAt,
      },
      owner: { userId: ownerUser?.userId ?? '', email: ownerUser?.email ?? '', name: ownerUser?.name ?? '' },
      members: enrichedMembers,
      recentAudit,
    };
  },

  async listUsers(
    _ctx: AuthContext,
    opts: { limit: number; cursor?: string; verified?: string; locked?: string; q?: string },
  ): Promise<{ items: AdminUserListItem[]; cursor?: string }> {
    const { items, cursor } = await adminRepository.listUsers(opts);
    const now = Math.floor(Date.now() / 1000);

    const enriched: AdminUserListItem[] = await Promise.all(
      items.map(async (u) => {
        const memberships = await membershipRepository.listByUser(u.userId);
        return {
          userId: u.userId, name: u.name, email: u.email, emailVerified: u.emailVerified,
          isLocked: Boolean(u.lockedUntil && u.lockedUntil > now),
          isSuperAdmin: u.isSuperAdmin || env.SUPERADMIN_USER_IDS.includes(u.userId),
          workspaceCount: memberships.length, createdAt: u.createdAt,
        };
      }),
    );
    return { items: enriched, cursor };
  },

  async getUserDetail(ctx: AuthContext, userId: string): Promise<AdminUserDetail> {
    const user = await adminRepository.getUser(userId);
    if (!user) throw new NotFoundError('User not found');

    const memberships = await membershipRepository.listByUser(userId);
    const now = Math.floor(Date.now() / 1000);

    const wsDetails = await Promise.all(
      memberships.map(async (m) => {
        const ws = await adminRepository.getWorkspace(m.workspaceId);
        return { workspaceId: m.workspaceId, name: ws?.name ?? '', role: m.role };
      }),
    );

    // Fetch audit logs across all user workspaces (not just lastWorkspaceId)
    const workspaceIds = memberships.map((m) => m.workspaceId);
    const auditResults = await Promise.all(
      workspaceIds.map((wsId) => adminRepository.listGlobalAudit({ limit: 100, workspace: wsId })),
    );
    const allAuditItems = auditResults.flatMap((r) => r.items);
    // Sort by timestamp descending and deduplicate
    allAuditItems.sort((a, b) => (b.timestamp > a.timestamp ? 1 : b.timestamp < a.timestamp ? -1 : 0));
    const recentAudit = allAuditItems.filter((e) => e.userId === userId).slice(0, 100);
    const loginHistory = allAuditItems.filter((e) => e.eventType.startsWith('auth.') && e.userId === userId).slice(0, 30);

    auditLog(ctx, { eventType: 'admin.user_viewed', entityType: 'user', entityId: userId, metadata: { actorType: 'superadmin' } }).catch((err: unknown) => { logger.warn('Failed to write audit log', { error: (err as Error).message }); });

    return {
      user: {
        userId: user.userId, name: user.name, email: user.email, emailVerified: user.emailVerified,
        isLocked: Boolean(user.lockedUntil && user.lockedUntil > now),
        isSuperAdmin: user.isSuperAdmin || env.SUPERADMIN_USER_IDS.includes(user.userId),
        createdAt: user.createdAt, lastWorkspaceId: user.lastWorkspaceId,
      },
      workspaces: wsDetails,
      loginHistory,
      recentAudit,
    };
  },

  // Delegate write actions
  confirmPassword: adminActions.confirmPassword,
  suspendWorkspace: adminActions.suspendWorkspace,
  unsuspendWorkspace: adminActions.unsuspendWorkspace,
  lockUser: adminActions.lockUser,
  unlockUser: adminActions.unlockUser,
  forcePasswordReset: adminActions.forcePasswordReset,
  resendVerification: adminActions.resendVerification,

  async listAudit(
    ctx: AuthContext,
    opts: { limit: number; cursor?: string; type?: string; workspace?: string; actor?: string; from?: string; to?: string },
  ) {
    auditLog(ctx, { eventType: 'admin.audit_searched', metadata: { actorType: 'superadmin', type: opts.type, workspace: opts.workspace, actor: opts.actor } }).catch((err: unknown) => { logger.warn('Failed to write audit log', { error: (err as Error).message }); });
    return adminRepository.listGlobalAudit(opts);
  },

  async getSystemInfo(): Promise<AdminSystemInfo> {
    const superadminIds = env.SUPERADMIN_USER_IDS;
    const superadmins = await Promise.all(
      superadminIds.map(async (id) => {
        const user = await userRepository.getById(id);
        return { userId: id, email: user?.email ?? 'unknown' };
      }),
    );
    return { superadmins, stage: env.STAGE, gitSha: env.GIT_SHA };
  },

  async getHealth(): Promise<AdminHealthCheck> {
    const results: AdminHealthCheck = { ddb: 'error', eventbridge: 'error', ses: 'error', anthropic: 'error' };
    try {
      await adminRepository.getDailyAggregates(1);
      results.ddb = 'ok';
    } catch (err) {
      logger.error('Admin health check DDB failed', { error: (err as Error).message });
    }
    try {
      const ebClient = new EventBridgeClient({ region: env.AWS_REGION });
      await ebClient.send(new DescribeEventBusCommand({ Name: env.EVENT_BUS_NAME }));
      results.eventbridge = 'ok';
    } catch (err) {
      logger.error('Admin health check EventBridge failed', { error: (err as Error).message });
    }

    try {
      const sesClient = new SESClient({ region: env.AWS_REGION });
      await sesClient.send(new GetSendQuotaCommand({}));
      results.ses = 'ok';
    } catch (err) {
      logger.error('Admin health check SES failed', { error: (err as Error).message });
    }
    // Anthropic key presence check (actual API ping deferred)
    results.anthropic = env.ANTHROPIC_API_KEY ? 'ok' : 'error';
    return results;
  },
};
