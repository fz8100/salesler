import { randomBytes, createHash } from 'node:crypto';
import { PutCommand, GetCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';
import { encrypt } from '@/lib/crypto';
import { ValidationError, TierLimitError } from '@/lib/errors';
import { getEffectiveLimit } from '@/constants';
import type { Tier } from '@/constants';
import { ddb, TABLE } from '@/lib/ddb';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { buildAuthUrl, exchangeCode, getUserEmail } from './calendar.google';
import type { AuthContext } from '@/features/auth/auth.types';
import type { IntegrationRecord } from '@/features/integrations/integration.types';
import type { CalendarCredentials } from './calendar.types';
import { env } from '@/lib/env';

const STATE_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

export const calendarServiceAuth = {
  async getAuthUrl(ctx: AuthContext, redirectTo?: string): Promise<string> {
    const safeRedirect =
      redirectTo && redirectTo.startsWith(env.APP_URL)
        ? redirectTo
        : `${env.APP_URL}/settings/integrations`;

    // Generate PKCE code_verifier + code_challenge
    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256')
      .update(codeVerifier)
      .digest('base64url');

    // Generate cryptographically random state nonce
    const state = randomBytes(32).toString('hex');
    const expiresAt = Date.now() + STATE_EXPIRY_MS;

    // Store state in DDB with TTL for server-side validation
    await ddb.send(
      new PutCommand({
        TableName: TABLE,
        Item: {
          PK: `OAUTH_STATE#${state}`,
          SK: `OAUTH_STATE#${state}`,
          workspaceId: ctx.workspaceId,
          userId: ctx.userId,
          codeVerifier,
          redirectTo: safeRedirect,
          expiresAt,
          ttl: Math.floor(expiresAt / 1000),
        },
      }),
    );

    return buildAuthUrl(state, {
      codeChallenge,
      codeChallengeMethod: 'S256',
    });
  },

  async handleCallback(
    code: string,
    stateParam: string,
  ): Promise<{ redirectTo: string }> {
    // Look up the state nonce from DDB
    const stateKey = `OAUTH_STATE#${stateParam}`;
    const { Item: stateRecord } = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: stateKey, SK: stateKey },
      }),
    );

    if (!stateRecord) {
      throw new ValidationError('Invalid or tampered OAuth state');
    }

    // Delete the state nonce immediately (single-use)
    await ddb.send(
      new DeleteCommand({
        TableName: TABLE,
        Key: { PK: stateKey, SK: stateKey },
      }),
    );

    // Verify expiry
    if (Date.now() > stateRecord.expiresAt) {
      throw new ValidationError('OAuth state expired — please try again');
    }

    const state = {
      workspaceId: stateRecord.workspaceId as string,
      userId: stateRecord.userId as string,
      codeVerifier: stateRecord.codeVerifier as string,
      redirectTo: stateRecord.redirectTo as string,
    };

    const redirectTo =
      state.redirectTo && state.redirectTo.startsWith(env.APP_URL)
        ? state.redirectTo
        : `${env.APP_URL}/settings/integrations`;

    // Exchange code with PKCE code_verifier
    const tokenResponse = await exchangeCode(code, state.codeVerifier);

    if (!tokenResponse.refresh_token) {
      throw new ValidationError(
        'No refresh token returned — please revoke access and reconnect',
      );
    }

    const email = await getUserEmail(tokenResponse.access_token);

    // Enforce calendar account limit per tier
    const wsProfile = await ddb.send(
      new GetCommand({
        TableName: TABLE,
        Key: { PK: `WS#${state.workspaceId}`, SK: 'PROFILE' },
        ProjectionExpression: 'tier',
      }),
    );
    const tier: Tier = ((wsProfile.Item as { tier?: Tier } | undefined)?.tier) ?? 'free';

    // Count existing connected calendar accounts and check for reconnection
    const existingCalendars = await integrationRepository.listByWorkspace(
      state.workspaceId,
      'google_calendar',
    );
    const isReconnect = existingCalendars.some((i) => i.email === email);
    const connectedCount = existingCalendars.filter((i) => i.status === 'connected').length;

    if (!isReconnect) {

      let seatCount = 1;
      if (tier === 'team') {
        const { membershipRepository } = await import('@/features/workspaces/membership.repository');
        seatCount = await membershipRepository.countMembers(state.workspaceId);
      }
      const limit = getEffectiveLimit(tier, 'calendar_accounts', seatCount);

      if (limit !== null && connectedCount >= limit) {
        throw new TierLimitError(
          `Your ${tier} plan allows ${limit} calendar account${limit === 1 ? '' : 's'}. Upgrade to connect more.`,
        );
      }
    }

    const credentials: CalendarCredentials = {
      refreshToken: tokenResponse.refresh_token,
      expiresAt: 0, // Force refresh on first sync
      selectedCalendarIds: ['primary'],
      syncTokens: {},
    };

    const now = new Date().toISOString();
    const integration: IntegrationRecord = {
      workspaceId: state.workspaceId,
      type: 'google_calendar',
      userId: state.userId,
      email,
      status: 'connected',
      encryptedCredentials: encrypt(JSON.stringify(credentials)),
      consecutiveFailures: 0,
      connectedAt: now,
      connectedBy: state.userId,
      createdAt: now,
      updatedAt: now,
    };

    await integrationRepository.upsert(integration);

    logger.info('Google Calendar connected', {
      workspaceId: state.workspaceId,
      userId: state.userId,
    });

    return { redirectTo };
  },
};
