import argon2 from 'argon2';
import { randomBytes, createHash, randomInt } from 'node:crypto';
import { ulid } from 'ulid';
import { env } from '@/lib/env';
import { signAccessToken } from '@/lib/jwt';
import { checkRateLimit } from '@/lib/rateLimit';
import { logger } from '@/lib/logger';
import { AuthenticationError, AppError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';
import { userRepository } from './auth.repository';
import { sessionRepository } from './session.repository';
import { bootstrapWorkspace, getWorkspaceInfoForUser } from './workspace.bootstrap';
import { sesService } from '@/lib/ses';
import { checkSuperadminDevice } from '@/features/admin/admin-device.service';
import type { LoginResult, RefreshResult, AuthContext } from './auth.types';
import type { SignupInput, LoginInput } from './auth.schemas';

const ARGON2_OPTS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
} as const;

const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const REFRESH_TOKEN_DAYS = 30;
const ACCESS_TOKEN_SECONDS = 900; // 15 minutes
const VERIFY_TOKEN_HOURS = 24;
const RESET_TOKEN_HOURS = 1;

function generateRefreshToken(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(raw).digest('hex');
  return { raw, hash };
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const authService = {
  async signup(input: SignupInput, ipAddress: string): Promise<void> {
    await checkRateLimit(`signup:${ipAddress}`, 3, 3600);

    const email = input.email.toLowerCase().trim();
    const existing = await userRepository.getByEmail(email);
    if (existing) {
      // Do not reveal email existence — same response time
      await sleep(randomInt(200, 450));
      return;
    }

    const passwordHash = await argon2.hash(input.password, ARGON2_OPTS);
    const userId = `usr_${ulid()}`;
    const verifyToken = randomBytes(32).toString('hex');
    const verifyTokenHash = hashToken(verifyToken);
    const now = new Date().toISOString();

    await userRepository.create({
      userId,
      email,
      name: input.name.trim(),
      passwordHash,
      emailVerified: false,
      isSuperAdmin: false,
      onboardingStep: 0,
      verifyTokenHash,
      verifyTokenExpiresAt: Date.now() + VERIFY_TOKEN_HOURS * 3600 * 1000,
      createdAt: now,
      updatedAt: now,
    });

    // Bootstrap default workspace
    const wsInfo = await bootstrapWorkspace(userId, input.name.trim());
    await userRepository.update(userId, {
      lastWorkspaceId: wsInfo.workspaceId,
      updatedAt: new Date().toISOString(),
    });

    await sesService.sendEmail({
      to: email,
      subject: 'Verify your email for Salesler',
      html: sesService.templates.verifyEmail({
        name: input.name.trim(),
        verifyUrl: `${env.APP_URL}/verify-email?token=${verifyToken}`,
      }),
    });

    logger.info('User signed up', { userId });
  },

  async login(
    input: LoginInput,
    ipAddress: string,
    userAgent: string,
  ): Promise<LoginResult> {
    await checkRateLimit(`login:${ipAddress}`, 5, 900);
    const email = input.email.toLowerCase().trim();
    await checkRateLimit(`login:email:${email}`, 5, 900);
    const user = await userRepository.getByEmail(email);

    if (!user) {
      await sleep(randomInt(200, 450));
      throw new AuthenticationError('Invalid email or password');
    }

    // Check account lockout
    if (user.lockedUntil && user.lockedUntil > Date.now()) {
      throw new AuthenticationError('Account temporarily locked. Try again later.');
    }

    const valid = await argon2.verify(user.passwordHash, input.password);
    if (!valid) {
      await handleFailedLogin(user.userId, user.failedLoginWindowStart);
      await sleep(randomInt(200, 450));
      throw new AuthenticationError('Invalid email or password');
    }

    if (!user.emailVerified) {
      throw new AppError('Please verify your email first', 'EMAIL_NOT_VERIFIED', 403);
    }

    // Clear failed login counters on success
    if (user.failedLoginAttempts && user.failedLoginAttempts > 0) {
      await userRepository.clearFailedLogins(user.userId);
    }

    const isSuperAdmin =
      env.SUPERADMIN_USER_IDS.includes(user.userId);

    const wsInfo = await getWorkspaceInfoForUser(user.userId, user.lastWorkspaceId);
    if (!wsInfo) {
      // No workspace found — shouldn't happen, but handle gracefully
      const newWs = await bootstrapWorkspace(user.userId, user.name);
      await userRepository.update(user.userId, {
        lastWorkspaceId: newWs.workspaceId,
        updatedAt: new Date().toISOString(),
      });
      return buildLoginResult(user, newWs, isSuperAdmin, ipAddress, userAgent);
    }

    return buildLoginResult(user, wsInfo, isSuperAdmin, ipAddress, userAgent);
  },

  async refresh(refreshTokenRaw: string): Promise<RefreshResult> {
    const hash = hashToken(refreshTokenRaw);
    let session = await sessionRepository.getByRefreshTokenHash(hash);

    // Token reuse detection: if the current hash is not found, check if it
    // matches a previousRefreshTokenHash — indicating a replayed old token.
    if (!session) {
      // Check if this is a reused (already-rotated) token
      const reusedPointer = await sessionRepository.getByPreviousTokenHash(hash);
      if (reusedPointer) {
        // Revoke ALL sessions for this user — this is a stolen token replay
        await sessionRepository.revokeAllForUser(reusedPointer.userId);
        logger.warn('Token reuse detected — all sessions revoked for user', {
          sessionId: reusedPointer.sessionId,
          userId: reusedPointer.userId,
        });
      }
      throw new AuthenticationError();
    }

    if (session.revokedAt) throw new AuthenticationError();
    if (session.expiresAt < Math.floor(Date.now() / 1000)) {
      throw new AuthenticationError();
    }

    const { raw: newRefresh, hash: newHash } = generateRefreshToken();
    try {
      await sessionRepository.rotateRefreshToken(session.userId, session.sessionId, newHash, hash);
    } catch (err) {
      // ConditionalCheckFailedException means another concurrent refresh beat us.
      // The current token is now stale — caller should retry with the new cookie.
      if ((err as { name?: string }).name === 'ConditionalCheckFailedException') {
        throw new AuthenticationError();
      }
      throw err;
    }

    const user = await userRepository.getById(session.userId);
    if (!user) throw new AuthenticationError();

    const isSuperAdmin =
      env.SUPERADMIN_USER_IDS.includes(user.userId);
    const wsInfo = await getWorkspaceInfoForUser(user.userId, user.lastWorkspaceId);
    if (!wsInfo) throw new AuthenticationError();

    const accessToken = signAccessToken({
      sub: user.userId,
      ws: wsInfo.workspaceId,
      role: wsInfo.role,
      tier: wsInfo.tier,
      sid: session.sessionId,
      ...(isSuperAdmin ? { sa: true as const } : {}),
    });

    return {
      accessToken,
      refreshToken: newRefresh,
      expiresIn: ACCESS_TOKEN_SECONDS,
      user: {
        id: user.userId,
        email: user.email,
        name: user.name,
        workspaceId: wsInfo.workspaceId,
        role: wsInfo.role,
        tier: wsInfo.tier,
        isSuperAdmin,
        emailVerified: user.emailVerified,
        onboardingStep: user.onboardingStep ?? 0,
      },
    };
  },

  async logout(userId: string, sessionId: string): Promise<void> {
    await sessionRepository.revoke(userId, sessionId);

    const user = await userRepository.getById(userId);
    if (user?.lastWorkspaceId) {
      const wsInfo = await getWorkspaceInfoForUser(userId, user.lastWorkspaceId);
      if (wsInfo) {
        auditLog(
          {
            userId,
            workspaceId: wsInfo.workspaceId,
            role: wsInfo.role,
            tier: wsInfo.tier,
            sessionId,
            isSuperAdmin: env.SUPERADMIN_USER_IDS.includes(userId),
          },
          {
            eventType: 'auth.logout',
            userName: user.name,
            userEmail: user.email,
          },
        ).catch((err) => logger.warn('Failed to write audit log', { err }));
      }
    }
  },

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
      resetTokenExpiresAt: Date.now() + RESET_TOKEN_HOURS * 3600 * 1000,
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
        ).catch((err) => logger.warn('Failed to write audit log', { err }));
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
        ).catch((err) => logger.warn('Failed to write audit log', { err }));
      }
    }

    logger.info('Password reset completed', { userId });
  },

  async verifyEmail(token: string): Promise<void> {
    const hash = hashToken(token);
    const user = await userRepository.getByVerifyTokenHash(hash);
    if (!user) throw new AuthenticationError('Invalid verification link');

    if (!user.verifyTokenExpiresAt) {
      throw new AuthenticationError('Invalid verification link');
    }

    if (user.verifyTokenExpiresAt < Date.now()) {
      throw new AuthenticationError('Verification link has expired');
    }

    await userRepository.update(user.userId, {
      emailVerified: true,
      verifyTokenHash: null,
      verifyTokenExpiresAt: null,
      updatedAt: new Date().toISOString(),
    });

    // Send welcome email
    await sesService.sendEmail({
      to: user.email,
      subject: 'Welcome to Salesler!',
      html: sesService.templates.welcome({ name: user.name }),
    });

    logger.info('Email verified', { userId: user.userId });
  },

  async resendVerification(email: string): Promise<void> {
    const user = await userRepository.getByEmail(email.toLowerCase().trim());
    if (!user || user.emailVerified) {
      // Always return success to prevent email enumeration
      return;
    }

    const verifyToken = randomBytes(32).toString('hex');
    const verifyTokenHash = hashToken(verifyToken);

    await userRepository.update(user.userId, {
      verifyTokenHash,
      verifyTokenExpiresAt: Date.now() + VERIFY_TOKEN_HOURS * 3600 * 1000,
      updatedAt: new Date().toISOString(),
    });

    await sesService.sendEmail({
      to: user.email,
      subject: 'Verify your email for Salesler',
      html: sesService.templates.verifyEmail({
        name: user.name,
        verifyUrl: `${env.APP_URL}/verify-email?token=${verifyToken}`,
      }),
    });

    logger.info('Verification email resent', { userId: user.userId });
  },

  async confirmPassword(ctx: AuthContext, password: string): Promise<void> {
    const user = await userRepository.getById(ctx.userId);
    if (!user) throw new AuthenticationError();
    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw new AuthenticationError('Password incorrect');
  },

  async getMe(userId: string): Promise<{
    id: string;
    email: string;
    name: string;
    workspaceId: string;
    role: string;
    tier: string;
    isSuperAdmin: boolean;
    emailVerified: boolean;
    onboardingStep: number;
  } | null> {
    const user = await userRepository.getById(userId);
    if (!user) return null;

    const isSuperAdmin =
      env.SUPERADMIN_USER_IDS.includes(user.userId);
    const wsInfo = await getWorkspaceInfoForUser(user.userId, user.lastWorkspaceId);

    return {
      id: user.userId,
      email: user.email,
      name: user.name,
      workspaceId: wsInfo?.workspaceId ?? '',
      role: wsInfo?.role ?? 'owner',
      tier: wsInfo?.tier ?? 'free',
      isSuperAdmin,
      emailVerified: user.emailVerified,
      onboardingStep: user.onboardingStep ?? 0,
    };
  },
};

async function handleFailedLogin(
  userId: string,
  windowStart?: number,
): Promise<void> {
  const now = Date.now();
  const windowValid = windowStart && now - windowStart < LOCKOUT_WINDOW_MS;

  if (!windowValid) {
    // Reset the window and start fresh count
    await userRepository.clearFailedLogins(userId);
    await userRepository.incrementFailedLogins(userId, now);
    return;
  }

  const count = await userRepository.incrementFailedLogins(userId, windowStart!);
  if (count >= LOCKOUT_THRESHOLD) {
    await userRepository.update(userId, {
      lockedUntil: now + LOCKOUT_DURATION_MS,
      updatedAt: new Date().toISOString(),
    });
    logger.warn('Account locked due to failed login attempts', { userId, attempts: count });
  }
}

async function buildLoginResult(
  user: { userId: string; email: string; name: string; emailVerified: boolean; onboardingStep: number },
  wsInfo: { workspaceId: string; role: 'owner' | 'member'; tier: 'free' | 'solo' | 'pro' | 'team' },
  isSuperAdmin: boolean,
  ipAddress: string,
  userAgent: string,
): Promise<LoginResult> {
  const sessionId = `sess_${ulid()}`;
  const now = new Date().toISOString();
  const { raw: refreshToken, hash: refreshTokenHash } = generateRefreshToken();

  await sessionRepository.create({
    sessionId,
    userId: user.userId,
    refreshTokenHash,
    ipAddress,
    userAgent,
    createdAt: now,
    lastUsedAt: now,
    expiresAt: Math.floor((Date.now() + REFRESH_TOKEN_DAYS * 24 * 3600 * 1000) / 1000),
  });

  const accessToken = signAccessToken({
    sub: user.userId,
    ws: wsInfo.workspaceId,
    role: wsInfo.role,
    tier: wsInfo.tier,
    sid: sessionId,
    ...(isSuperAdmin ? { sa: true as const } : {}),
  });

  auditLog(
    {
      userId: user.userId,
      workspaceId: wsInfo.workspaceId,
      role: wsInfo.role,
      tier: wsInfo.tier,
      sessionId,
      isSuperAdmin,
    },
    {
      eventType: 'auth.login',
      ipAddress,
      userAgent,
      userName: user.name,
      userEmail: user.email,
    },
  ).catch((err) => logger.warn('Failed to write audit log', { err }));

  logger.info('User logged in', { userId: user.userId, workspaceId: wsInfo.workspaceId });

  // Superadmin new-device check (fire-and-forget)
  if (isSuperAdmin) {
    checkSuperadminDevice(
      { userId: user.userId, workspaceId: wsInfo.workspaceId, role: wsInfo.role, tier: wsInfo.tier, sessionId, isSuperAdmin },
      { userId: user.userId, name: user.name, email: user.email },
      ipAddress,
      userAgent,
    ).catch((err) => logger.warn('Superadmin device check failed', { err }));
  }

  return {
    accessToken,
    refreshToken,
    expiresIn: ACCESS_TOKEN_SECONDS,
    user: {
      id: user.userId,
      email: user.email,
      name: user.name,
      workspaceId: wsInfo.workspaceId,
      role: wsInfo.role,
      tier: wsInfo.tier,
      isSuperAdmin,
      emailVerified: user.emailVerified,
      onboardingStep: user.onboardingStep ?? 0,
    },
  };
}
