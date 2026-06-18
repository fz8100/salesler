import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { env } from '@/lib/env';
import { checkRateLimit } from '@/lib/rateLimit';
import { logger } from '@/lib/logger';
import { AuthenticationError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';
import { userRepository } from './auth.repository';
import { sessionRepository } from './session.repository';
import { getWorkspaceInfoForUser } from './workspace.bootstrap';
import { sesService } from '@/lib/ses';
import { ARGON2_OPTS, RESET_TOKEN_MINUTES, hashToken, sleep } from './auth.constants';
import type { AuthContext } from './auth.types';

export const authServicePassword = {
  async forgotPassword(email: string, ipAddress: string): Promise<void> {
    const start = Date.now();

    await checkRateLimit(`forgot:${email}`, 3, 3600);
    await checkRateLimit(`forgot:${ipAddress}`, 10, 3600);

    const user = await userRepository.getByEmail(email.toLowerCase().trim());
    if (!user) {
      // Don't reveal email existence — normalize timing
      const elapsed = Date.now() - start;
      if (elapsed < 300) await sleep(300 - elapsed);
      return;
    }

    const resetToken = randomBytes(32).toString('hex');
    const resetTokenHash = hashToken(resetToken);

    await userRepository.update(user.userId, {
      resetTokenHash,
      resetTokenExpiresAt: Date.now() + RESET_TOKEN_MINUTES * 60 * 1000,
      updatedAt: new Date().toISOString(),
    });

    await sesService.sendEmail({
      to: user.email,
      subject: 'Reset your Salesler password',
      html: sesService.templates.resetPassword({
        name: user.name,
        resetUrl: `${env.APP_URL}/reset-password?token=${resetToken}`,
      }),
    });

    if (user.lastWorkspaceId) {
      const wsInfo = await getWorkspaceInfoForUser(user.userId, user.lastWorkspaceId);
      if (wsInfo) {
        auditLog(
          {
            userId: user.userId,
            workspaceId: wsInfo.workspaceId,
            role: wsInfo.role,
            tier: wsInfo.tier,
            sessionId: '',
            isSuperAdmin: false,
          },
          {
            eventType: 'auth.password_reset_requested',
            metadata: { email: user.email },
            userName: user.name,
            userEmail: user.email,
          },
        ).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });
      }
    }

    // Normalize timing to prevent user enumeration via response time
    const elapsed = Date.now() - start;
    if (elapsed < 300) await sleep(300 - elapsed);

    logger.info('Password reset requested', { userId: user.userId });
  },

  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<void> {
    const hash = hashToken(token);
    const user = await userRepository.getByResetTokenHash(hash);
    if (!user) throw new AuthenticationError('Invalid or expired reset link');

    await checkRateLimit(`reset:${user.userId}`, 5, 900);

    if (!user.resetTokenExpiresAt) {
      throw new AuthenticationError('Invalid or expired reset link');
    }

    if (user.resetTokenExpiresAt < Date.now()) {
      throw new AuthenticationError('Reset link has expired');
    }

    // Verify email is verified before allowing password reset
    if (!user.emailVerified) {
      throw new AuthenticationError('Email must be verified before resetting password');
    }

    const passwordHash = await argon2.hash(newPassword, ARGON2_OPTS);
    const userId = user.userId;

    await userRepository.update(userId, {
      passwordHash,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      updatedAt: new Date().toISOString(),
    });

    // Invalidate all sessions — security requirement
    await sessionRepository.revokeAllForUser(userId);

    if (user.lastWorkspaceId) {
      const wsInfo = await getWorkspaceInfoForUser(userId, user.lastWorkspaceId);
      if (wsInfo) {
        auditLog(
          {
            userId,
            workspaceId: wsInfo.workspaceId,
            role: wsInfo.role,
            tier: wsInfo.tier,
            sessionId: '',
            isSuperAdmin: env.SUPERADMIN_USER_IDS.includes(userId),
          },
          {
            eventType: 'auth.password_reset_completed',
            userName: user.name,
            userEmail: user.email,
          },
        ).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });
      }
    }

    logger.info('Password reset completed', { userId });
  },

  async changePassword(ctx: AuthContext, currentPassword: string, newPassword: string): Promise<void> {
    const user = await userRepository.getById(ctx.userId);
    if (!user) throw new AuthenticationError();

    const valid = await argon2.verify(user.passwordHash, currentPassword);
    if (!valid) throw new AuthenticationError('Current password is incorrect');

    const passwordHash = await argon2.hash(newPassword, ARGON2_OPTS);
    await userRepository.update(ctx.userId, {
      passwordHash,
      updatedAt: new Date().toISOString(),
    });

    // Revoke all other sessions (keep current session active)
    await sessionRepository.revokeAllForUser(ctx.userId);

    logger.info('Password changed', { userId: ctx.userId });
  },

  async confirmPassword(ctx: AuthContext, password: string): Promise<void> {
    const user = await userRepository.getById(ctx.userId);
    if (!user) throw new AuthenticationError();
    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw new AuthenticationError('Password incorrect');
  },
};
