import { randomInt } from 'node:crypto';
import argon2 from 'argon2';
import { ulid } from 'ulid';
import { env } from '@/lib/env';
import { signAccessToken } from '@/lib/jwt';
import { checkRateLimit } from '@/lib/rateLimit';
import { logger } from '@/lib/logger';
import { AuthenticationError } from '@/lib/errors';
import { auditLog } from '@/features/audit/audit.service';
import { userRepository } from './auth.repository';
import { sessionRepository } from './session.repository';
import { getWorkspaceInfoForUser, bootstrapWorkspace } from './workspace.bootstrap';
import { checkSuperadminDevice } from '@/features/admin/admin-device.service';
import {
  generateRefreshToken,
  hashToken,
  ACCESS_TOKEN_SECONDS,
  REFRESH_TOKEN_DAYS,
  LOCKOUT_WINDOW_MS,
  LOCKOUT_THRESHOLD,
  LOCKOUT_DURATION_MS,
  sleep,
} from './auth.constants';
import type { LoginResult, RefreshResult } from './auth.types';
import type { LoginInput } from './auth.schemas';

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

  if (!windowStart) {
    throw new Error('Unexpected: windowStart is undefined despite valid window');
  }

  const count = await userRepository.incrementFailedLogins(userId, windowStart);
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
  wsInfo: { workspaceId: string; role: 'owner' | 'member'; tier: 'free' | 'solo' | 'team' },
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
    emailVerified: user.emailVerified,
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
  ).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });

  logger.info('User logged in', { userId: user.userId, workspaceId: wsInfo.workspaceId });

  // Superadmin new-device check (fire-and-forget)
  if (isSuperAdmin) {
    checkSuperadminDevice(
      { userId: user.userId, workspaceId: wsInfo.workspaceId, role: wsInfo.role, tier: wsInfo.tier, sessionId, isSuperAdmin },
      { userId: user.userId, name: user.name, email: user.email },
      ipAddress,
      userAgent,
    ).catch((err: unknown) => { logger.warn('Superadmin device check failed', { err }); });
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

export const authServiceLogin = {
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
    const session = await sessionRepository.getByRefreshTokenHash(hash);

    if (!session) throw new AuthenticationError();
    if (session.revokedAt) throw new AuthenticationError();
    if (session.expiresAt < Math.floor(Date.now() / 1000)) {
      throw new AuthenticationError();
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
      emailVerified: user.emailVerified,
      ...(isSuperAdmin ? { sa: true as const } : {}),
    });

    // Rotate refresh token: issue a new one and invalidate the old
    const { raw: newRefreshToken, hash: newRefreshHash } = generateRefreshToken();
    await sessionRepository.rotateRefreshToken(session.userId, session.sessionId, newRefreshHash);

    return {
      accessToken,
      refreshToken: newRefreshToken,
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
        ).catch((err: unknown) => { logger.warn('Failed to write audit log', { err }); });
      }
    }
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
