import { randomBytes, randomInt } from 'node:crypto';
import { ulid } from 'ulid';
import argon2 from 'argon2';
import { env } from '@/lib/env';
import { checkRateLimit } from '@/lib/rateLimit';
import { logger } from '@/lib/logger';
import { AuthenticationError } from '@/lib/errors';
import { userRepository } from './auth.repository';
import { bootstrapWorkspace } from './workspace.bootstrap';
import { sesService } from '@/lib/ses';
import { ARGON2_OPTS, VERIFY_TOKEN_HOURS, hashToken, sleep } from './auth.constants';
import type { SignupInput } from './auth.schemas';

export const authServiceRegistration = {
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
    const normalized = email.toLowerCase().trim();
    await checkRateLimit(`resend:${normalized}`, 3, 3600);

    const user = await userRepository.getByEmail(normalized);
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
};
