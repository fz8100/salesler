import { logger } from '@/lib/logger';
import { encrypt, decrypt } from '@/lib/crypto';
import { withRetry } from '@/lib/retry';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { calendarRepository } from './calendar.repository';
import {
  refreshAccessToken,
  fetchEvents,
  ensureValidToken,
} from './calendar.google';
import { processGoogleEvents, classifyAndLink } from './calendar.linker';
import type { IntegrationRecord } from '@/features/integrations/integration.types';
import type { CalendarCredentials, CalendarEventRecord } from './calendar.types';

const MAX_CONSECUTIVE_FAILURES = 5;
const SYNC_WINDOW_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export async function syncAllCalendars(): Promise<void> {
  const integrations = await integrationRepository.listByTypeForSync('google_calendar');
  logger.info('Calendar sync started', { integrationCount: integrations.length });

  for (const integration of integrations) {
    try {
      await syncIntegration(integration);
    } catch (err) {
      logger.error('Calendar sync failed for integration', err, {
        workspaceId: integration.workspaceId,
        userId: integration.userId,
      });

      const failures = await integrationRepository.recordFailure(
        integration.workspaceId,
        'google_calendar',
        integration.userId,
        integration.email,
        err instanceof Error ? err.message : 'Unknown error',
      );

      if (failures >= MAX_CONSECUTIVE_FAILURES) {
        await integrationRepository.markError(
          integration.workspaceId,
          'google_calendar',
          integration.userId,
          integration.email,
        );
        logger.warn('Calendar integration marked as error after failures', {
          workspaceId: integration.workspaceId,
          userId: integration.userId,
          failures,
        });
      }
    }
  }

  logger.info('Calendar sync completed');
}

async function syncIntegration(integration: IntegrationRecord): Promise<void> {
  if (!integration.encryptedCredentials) {
    logger.warn('No credentials for calendar integration', {
      workspaceId: integration.workspaceId,
      userId: integration.userId,
    });
    return;
  }

  const credentials: CalendarCredentials = JSON.parse(
    decrypt(integration.encryptedCredentials),
  );

  // Only refresh access token when expired; otherwise reuse the stored one.
  let accessToken: string;
  if (!ensureValidToken(credentials)) {
    const refreshed = await withRetry(() => refreshAccessToken(credentials.refreshToken), { maxAttempts: 2 });
    accessToken = refreshed.accessToken;
    credentials.accessToken = refreshed.accessToken;
    credentials.expiresAt = refreshed.expiresAt;
    // Persist refreshed token immediately so it's not lost on subsequent failure
    await integrationRepository.upsert({
      ...integration,
      encryptedCredentials: encrypt(JSON.stringify(credentials)),
      updatedAt: new Date().toISOString(),
    }).catch(() => {});
  } else {
    // Token still valid — reuse stored access token
    accessToken = credentials.accessToken ?? '';
    if (!accessToken) {
      // No stored token despite valid expiry — refresh once
      const refreshed = await withRetry(() => refreshAccessToken(credentials.refreshToken), { maxAttempts: 2 });
      accessToken = refreshed.accessToken;
      credentials.accessToken = refreshed.accessToken;
      credentials.expiresAt = refreshed.expiresAt;
    }
  }

  const calendarIds =
    credentials.selectedCalendarIds.length > 0
      ? credentials.selectedCalendarIds
      : ['primary'];

  const allNewEvents: CalendarEventRecord[] = [];

  for (const calendarId of calendarIds) {
    const syncToken = credentials.syncTokens[calendarId];
    const events = await syncCalendar(
      accessToken,
      calendarId,
      syncToken,
      integration,
      credentials,
    );
    allNewEvents.push(...events);
  }

  // Store events
  if (allNewEvents.length > 0) {
    // Handle cancelled events separately
    const cancelled = allNewEvents.filter((e) => e.status === 'cancelled');
    const active = allNewEvents.filter((e) => e.status !== 'cancelled');

    if (active.length > 0) {
      await calendarRepository.upsertEvents(active);
    }

    for (const event of cancelled) {
      await calendarRepository.markCancelled(
        event.workspaceId,
        event.userId,
        event.start.slice(0, 10),
        event.eventId,
      );
    }
  }

  // Classify events with external attendees
  const eventsToClassify = allNewEvents.filter(
    (e) => e.status !== 'cancelled' && e.attendees.length > 0 && !e.linkedDealId,
  );

  if (eventsToClassify.length > 0) {
    await classifyAndLink(integration.workspaceId, eventsToClassify);
  }

  // If integration was in error state, auto-recover it
  if (integration.status === 'error') {
    await integrationRepository.upsert({
      ...integration,
      status: 'connected' as const,
      consecutiveFailures: 0,
      encryptedCredentials: encrypt(JSON.stringify(credentials)),
      updatedAt: new Date().toISOString(),
    });
  } else {
    // Save updated credentials
    await integrationRepository.upsert({
      ...integration,
      encryptedCredentials: encrypt(JSON.stringify(credentials)),
      updatedAt: new Date().toISOString(),
    });
  }

  await integrationRepository.recordSuccess(
    integration.workspaceId,
    'google_calendar',
    integration.userId,
    integration.email,
  );

  logger.info('Calendar sync completed for integration', {
    workspaceId: integration.workspaceId,
    userId: integration.userId,
    eventsProcessed: allNewEvents.length,
    eventsClassified: eventsToClassify.length,
  });
}

async function syncCalendar(
  accessToken: string,
  calendarId: string,
  syncToken: string | undefined,
  integration: IntegrationRecord,
  credentials: CalendarCredentials,
): Promise<CalendarEventRecord[]> {
  const now = Date.now();
  const timeMin = new Date(now - SYNC_WINDOW_DAYS * MS_PER_DAY).toISOString();
  const timeMax = new Date(now + SYNC_WINDOW_DAYS * MS_PER_DAY).toISOString();

  let result = await withRetry(
    () => fetchEvents(accessToken, calendarId, {
      syncToken,
      timeMin: syncToken ? undefined : timeMin,
      timeMax: syncToken ? undefined : timeMax,
    }),
    { maxAttempts: 2 },
  );

  // 410 Gone: syncToken invalid, do full sync
  if (!result.nextSyncToken && syncToken) {
    result = await withRetry(
      () => fetchEvents(accessToken, calendarId, { timeMin, timeMax }),
      { maxAttempts: 2 },
    );
  }

  // Store per-calendar sync token
  if (result.nextSyncToken) {
    credentials.syncTokens[calendarId] = result.nextSyncToken;
  }

  return processGoogleEvents(
    result.events,
    integration.workspaceId,
    integration.userId,
    calendarId,
  );
}
