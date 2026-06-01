import { logger } from '@/lib/logger';
import { encrypt, decrypt } from '@/lib/crypto';
import { NotFoundError, ExternalServiceError, ValidationError } from '@/lib/errors';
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
  getAuthUrl(ctx: AuthContext): string {
    const state = encrypt(
      JSON.stringify({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        ts: Date.now(),
        redirectTo: `${env.APP_URL}/settings/integrations`,
      }),
    );
    return buildAuthUrl(state);
  },

  async handleCallback(
    code: string,
    encryptedState: string,
  ): Promise<{ redirectTo: string }> {
    let state: {
      workspaceId: string;
      userId: string;
      ts: number;
      redirectTo: string;
    };

    try {
      state = JSON.parse(decrypt(encryptedState));
    } catch {
      throw new ValidationError('Invalid or tampered OAuth state');
    }

    if (Date.now() - state.ts > STATE_EXPIRY_MS) {
      throw new ValidationError('OAuth state expired — please try again');
    }

    const redirectTo =
      state.redirectTo && state.redirectTo.startsWith(env.APP_URL)
        ? state.redirectTo
        : `${env.APP_URL}/settings/integrations`;

    const tokenResponse = await exchangeCode(code);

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
  return refreshAccessToken(credentials.refreshToken);
}
