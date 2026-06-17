import { NotFoundError } from '@/lib/errors';
import { integrationRepository } from '@/features/integrations/integration.repository';
import { refreshAccessToken } from './calendar.google';
import type { AuthContext } from '@/features/auth/auth.types';
import type { IntegrationRecord } from '@/features/integrations/integration.types';
import type { CalendarCredentials } from './calendar.types';

export async function findUserIntegration(ctx: AuthContext): Promise<IntegrationRecord> {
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

export async function ensureFreshToken(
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
