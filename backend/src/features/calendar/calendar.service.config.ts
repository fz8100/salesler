import { logger } from '@/lib/logger';
import { encrypt, decrypt } from '@/lib/crypto';
import { ExternalServiceError } from '@/lib/errors';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { calendarRepository } from './calendar.repository';
import { listCalendars as listGoogleCalendars } from './calendar.google';
import { findUserIntegration, ensureFreshToken } from './calendar.service.helpers';
import type { AuthContext } from '@/features/auth/auth.types';
import type { CalendarCredentials, CalendarStatusResponse, CalendarListItem } from './calendar.types';
import type { ConfigUpdateInput } from './calendar.schemas';

export const calendarServiceConfig = {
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
    const calendars = await listGoogleCalendars(accessToken);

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
};
