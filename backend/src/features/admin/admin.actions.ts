import { randomBytes, createHash } from 'node:crypto';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';
import { authService } from '@/features/auth/auth.service';
import { userRepository } from '@/features/auth/auth.repository';
import { sessionRepository } from '@/features/auth/session.repository';
import { sesService } from '@/lib/ses';
import { adminRepository } from './admin.repository';
import type { AuthContext } from '@/features/auth/auth.types';

export const adminActions = {
  async confirmPassword(ctx: AuthContext, password: string): Promise<void> {
    await authService.confirmPassword(ctx, password);
  },

  async suspendWorkspace(ctx: AuthContext, workspaceId: string, reason: string): Promise<void> {
    const ws = await adminRepository.getWorkspace(workspaceId);
    if (!ws) throw new NotFoundError('Workspace not found');

    await adminRepository.suspendWorkspace(workspaceId, ctx.userId, reason);
    await auditLog(ctx, {
      eventType: 'admin.workspace_suspended',
      entityType: 'workspace',
      entityId: workspaceId,
      metadata: { reason, actorType: 'superadmin' },
    });
  },

  async unsuspendWorkspace(ctx: AuthContext, workspaceId: string): Promise<void> {
    const ws = await adminRepository.getWorkspace(workspaceId);
    if (!ws) throw new NotFoundError('Workspace not found');

    await adminRepository.unsuspendWorkspace(workspaceId);
    await auditLog(ctx, {
      eventType: 'admin.workspace_unsuspended',
      entityType: 'workspace',
      entityId: workspaceId,
      metadata: { actorType: 'superadmin' },
    });
  },

  async lockUser(ctx: AuthContext, userId: string, reason: string): Promise<void> {
    const user = await adminRepository.getUser(userId);
    if (!user) throw new NotFoundError('User not found');

    await adminRepository.lockUser(userId);
    await auditLog(ctx, {
      eventType: 'admin.user_locked',
      entityType: 'user',
      entityId: userId,
      metadata: { reason, actorType: 'superadmin' },
    });
  },

  async unlockUser(ctx: AuthContext, userId: string): Promise<void> {
    const user = await adminRepository.getUser(userId);
    if (!user) throw new NotFoundError('User not found');

    await adminRepository.unlockUser(userId);
    await auditLog(ctx, {
      eventType: 'admin.user_unlocked',
      entityType: 'user',
      entityId: userId,
      metadata: { actorType: 'superadmin' },
    });
  },

  async forcePasswordReset(ctx: AuthContext, userId: string): Promise<void> {
    const user = await adminRepository.getUser(userId);
    if (!user) throw new NotFoundError('User not found');

    const resetToken = randomBytes(32).toString('hex');
    const resetTokenHash = createHash('sha256').update(resetToken).digest('hex');

    await userRepository.update(userId, {
      resetTokenHash,
      resetTokenExpiresAt: Date.now() + 3600 * 1000,
      updatedAt: new Date().toISOString(),
    });

    await sessionRepository.revokeAllForUser(userId);

    await sesService.sendEmail({
      to: user.email,
      subject: 'Password reset required — Salesler',
      html: sesService.templates.resetPassword({
        name: user.name,
        resetUrl: `${env.APP_URL}/reset-password?token=${resetToken}&u=${userId}`,
      }),
    });

    await auditLog(ctx, {
      eventType: 'admin.force_password_reset',
      entityType: 'user',
      entityId: userId,
      metadata: { actorType: 'superadmin' },
    });

    logger.info('Admin forced password reset', { targetUserId: userId, adminUserId: ctx.userId });
  },

  async resendVerification(ctx: AuthContext, userId: string): Promise<void> {
    const user = await adminRepository.getUser(userId);
    if (!user) throw new NotFoundError('User not found');
    if (user.emailVerified) throw new ValidationError('User is already verified');

    const verifyToken = randomBytes(32).toString('hex');
    const verifyTokenHash = createHash('sha256').update(verifyToken).digest('hex');

    await userRepository.update(userId, {
      verifyTokenHash,
      verifyTokenExpiresAt: Date.now() + 24 * 3600 * 1000,
      updatedAt: new Date().toISOString(),
    });

    await sesService.sendEmail({
      to: user.email,
      subject: 'Verify your email for Salesler',
      html: sesService.templates.verifyEmail({
        name: user.name,
        verifyUrl: `${env.APP_URL}/verify-email?token=${verifyToken}&u=${userId}`,
      }),
    });

    await auditLog(ctx, {
      eventType: 'admin.resend_verification',
      entityType: 'user',
      entityId: userId,
      metadata: { actorType: 'superadmin' },
    });
  },
};
