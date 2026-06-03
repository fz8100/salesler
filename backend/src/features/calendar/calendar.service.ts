import { randomBytes, createHash } from 'node:crypto';
import { PutCommand, GetCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';
import { encrypt, decrypt } from '@/lib/crypto';
import { NotFoundError, ExternalServiceError, ValidationError } from '@/lib/errors';
import { ddb, TABLE } from '@/lib/ddb';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { dealRepository } from '@/features/deals/deal.repository';
import { calendarRepository } from './calendar.repository';
import {
  buildAuthUrl,
  exchangeCode,
  getUserEmail,
  listCalendars,
  refreshAccessToken,
} from './calendar.google';
import type { AuthContext } from '@/features/auth/auth.types';
import type { IntegrationRecord } from '@/features/integrations/integration.types';
import type {
  CalendarCredentials,
  CalendarEventRecord,
  CalendarStatusResponse,
  CalendarListItem,
} from './calendar.types';
import type { ConfigUpdateInput, LinkDealInput } from './calendar.schemas';
import { env } from '@/lib/env';

const STATE_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

export const calendarService = {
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

  async getStatus(ctx: AuthContext): Promise<CalendarStatusResponse> {
    const integrations = await integrationRepository.listByWorkspaceAndUser(
      ctx.workspaceId,
      ctx.userId,
      'google_calendar',
    );

    const active = integrations.find(
      (i) => i.status === 'connected' || i.status === 'error',
    );

    if (!active) {
      return { connected: false };
    }

    let selectedCalendarIds: string[] = [];
    if (active.encryptedCredentials) {
      try {
        const creds: CalendarCredentials = JSON.parse(
          decrypt(active.encryptedCredentials),
        );
        selectedCalendarIds = creds.selectedCalendarIds;
      } catch {
        // Credentials corrupted, still return status
      }
    }

    return {
      connected: active.status === 'connected',
      email: active.email,
      status: active.status,
      lastSuccessAt: active.lastSuccessAt,
      lastError: active.lastError,
      selectedCalendarIds,
    };
  },

  async listCalendars(ctx: AuthContext): Promise<CalendarListItem[]> {
    const integration = await findUserIntegration(ctx);
    if (!integration.encryptedCredentials) {
      throw new ExternalServiceError('Google Calendar: no credentials');
    }

    const credentials: CalendarCredentials = JSON.parse(
      decrypt(integration.encryptedCredentials),
    );

    const { accessToken } = await ensureFreshToken(credentials);
    const calendars = await listCalendars(accessToken);

    return calendars.map((c) => ({
      id: c.id,
      name: c.summary,
      isPrimary: c.primary ?? false,
      isSelected: credentials.selectedCalendarIds.includes(c.id),
    }));
  },

  async updateConfig(ctx: AuthContext, input: ConfigUpdateInput): Promise<void> {
    const integration = await findUserIntegration(ctx);
    if (!integration.encryptedCredentials) {
      throw new ExternalServiceError('Google Calendar: no credentials');
    }

    const credentials: CalendarCredentials = JSON.parse(
      decrypt(integration.encryptedCredentials),
    );
    credentials.selectedCalendarIds = input.selectedCalendarIds;

    await integrationRepository.upsert({
      ...integration,
      encryptedCredentials: encrypt(JSON.stringify(credentials)),
      updatedAt: new Date().toISOString(),
    });

    logger.info('Calendar config updated', {
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      calendarIds: input.selectedCalendarIds,
    });
  },

  async disconnect(ctx: AuthContext): Promise<void> {
    const integration = await findUserIntegration(ctx);

    await integrationRepository.markDisconnected(
      ctx.workspaceId,
      'google_calendar',
      ctx.userId,
      integration.email,
    );

    // Soft-delete calendar events (preserve history)
    await calendarRepository.softDeleteByUser(ctx.workspaceId, ctx.userId);

    logger.info('Google Calendar disconnected', {
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
    });
  },

  async getEvents(
    ctx: AuthContext,
    date: string,
  ): Promise<CalendarEventRecord[]> {
    const events = await calendarRepository.listByUserAndDate(
      ctx.workspaceId,
      ctx.userId,
      date,
    );

    return events.sort((a, b) => a.start.localeCompare(b.start));
  },

  async linkDeal(
    ctx: AuthContext,
    eventId: string,
    input: LinkDealInput,
  ): Promise<void> {
    const deal = await dealRepository.getById(ctx.workspaceId, input.dealId);
    if (!deal || deal.deletedAt) {
      throw new NotFoundError('Deal not found');
    }

    const event = await calendarRepository.findByEventId(
      ctx.workspaceId,
      ctx.userId,
      eventId,
    );
    if (!event) {
      throw new NotFoundError('Calendar event not found');
    }

    // M-39: Verify the calendar event belongs to the caller's workspace
    if (event.workspaceId !== ctx.workspaceId) {
      throw new ValidationError('Calendar event does not belong to this workspace');
    }

    const date = event.start.slice(0, 10);
    await calendarRepository.linkDeal(
      ctx.workspaceId,
      ctx.userId,
      date,
      eventId,
      input.dealId,
      'user',
    );

    logger.info('Calendar event linked to deal', {
      workspaceId: ctx.workspaceId,
      eventId,
      dealId: input.dealId,
    });
  },

  async unlinkDeal(ctx: AuthContext, eventId: string): Promise<void> {
    const event = await calendarRepository.findByEventId(
      ctx.workspaceId,
      ctx.userId,
      eventId,
    );
    if (!event) {
      throw new NotFoundError('Calendar event not found');
    }

    // M-39: Verify the calendar event belongs to the caller's workspace
    if (event.workspaceId !== ctx.workspaceId) {
      throw new ValidationError('Calendar event does not belong to this workspace');
    }

    const date = event.start.slice(0, 10);
    await calendarRepository.unlinkDeal(ctx.workspaceId, ctx.userId, date, eventId);

    logger.info('Calendar event unlinked from deal', {
      workspaceId: ctx.workspaceId,
      eventId,
    });
  },
};

async function findUserIntegration(ctx: AuthContext): Promise<IntegrationRecord> {
  const integrations = await integrationRepository.listByWorkspaceAndUser(
    ctx.workspaceId,
    ctx.userId,
    'google_calendar',
  );

  const active = integrations.find(
    (i) => i.status === 'connected' || i.status === 'error',
  );

  if (!active) {
    throw new NotFoundError('No active calendar integration found');
  }

  return active;
}

async function ensureFreshToken(
  credentials: CalendarCredentials,
): Promise<{ accessToken: string }> {
  // Reuse stored access token if it's still valid (with 60s buffer)
  if (credentials.accessToken && credentials.expiresAt > Date.now() + 60 * 1000) {
    return { accessToken: credentials.accessToken };
  }
  const refreshed = await refreshAccessToken(credentials.refreshToken);
  // Store for later reuse
  credentials.accessToken = refreshed.accessToken;
  credentials.expiresAt = refreshed.expiresAt;
  return { accessToken: refreshed.accessToken };
}
