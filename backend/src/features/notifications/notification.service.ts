import jwt from 'jsonwebtoken';
import type { AuthContext } from '@/features/auth/auth.types';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { notificationRepository } from './notification.repository';
import { pushRepository } from './push.repository';
import {
  DEFAULT_PREFERENCES,
  DEFAULT_QUIET_HOURS,
  CRITICAL_TYPES,
} from './notification.types';
import type {
  NotificationRecord,
  NotificationPreferencesRecord,
  ChannelPreference,
} from './notification.types';

export const notificationService = {
  async list(
    ctx: AuthContext,
    opts: { unread?: boolean; limit?: number; cursor?: string },
  ): Promise<{
    notifications: NotificationRecord[];
    unreadCount: number;
    nextCursor: string | null;
  }> {
    const [result, unreadCount] = await Promise.all([
      notificationRepository.list(ctx.userId, { ...opts, workspaceId: ctx.workspaceId }),
      notificationRepository.getUnreadCount(ctx.userId, ctx.workspaceId),
    ]);

    return {
      notifications: result.items,
      unreadCount,
      nextCursor: result.nextCursor,
    };
  },

  async markRead(ctx: AuthContext, notificationId: string): Promise<void> {
    await notificationRepository.markRead(ctx.userId, notificationId);
  },

  async markAllRead(ctx: AuthContext): Promise<{ marked: number }> {
    const count = await notificationRepository.markAllRead(
      ctx.userId,
      ctx.workspaceId,
    );
    return { marked: count };
  },

  async getPreferences(
    ctx: AuthContext,
  ): Promise<NotificationPreferencesRecord> {
    const existing = await notificationRepository.getPreferences(
      ctx.userId,
      ctx.workspaceId,
    );

    if (existing) return existing;

    // Return defaults
    return {
      userId: ctx.userId,
      workspaceId: ctx.workspaceId,
      preferences: { ...DEFAULT_PREFERENCES },
      quietHours: { ...DEFAULT_QUIET_HOURS },
      sound: false,
      updatedAt: new Date().toISOString(),
    };
  },

  async updatePreferences(
    ctx: AuthContext,
    input: {
      preferences?: Record<string, Partial<ChannelPreference>>;
      quietHours?: {
        enabled: boolean;
        startHour: number;
        endHour: number;
        timezone: string;
      };
      sound?: boolean;
    },
  ): Promise<NotificationPreferencesRecord> {
    const existing = await notificationRepository.getPreferences(
      ctx.userId,
      ctx.workspaceId,
    );

    const current = existing ?? {
      userId: ctx.userId,
      workspaceId: ctx.workspaceId,
      preferences: { ...DEFAULT_PREFERENCES },
      quietHours: { ...DEFAULT_QUIET_HOURS },
      sound: false,
      updatedAt: new Date().toISOString(),
    };

    // Merge preferences (only update provided keys)
    if (input.preferences) {
      for (const [key, value] of Object.entries(input.preferences)) {
        // Critical types cannot be muted
        if ((CRITICAL_TYPES as ReadonlySet<string>).has(key)) continue;

        const prev = current.preferences[key] ?? { inApp: true, email: 'off' };
        current.preferences[key] = {
          inApp: value.inApp ?? prev.inApp,
          email: value.email ?? prev.email,
        };
      }
    }

    if (input.quietHours) {
      current.quietHours = input.quietHours;
    }

    if (input.sound !== undefined) {
      current.sound = input.sound;
    }

    current.updatedAt = new Date().toISOString();

    await notificationRepository.upsertPreferences(current);
    return current;
  },

  async subscribePush(
    ctx: AuthContext,
    input: { endpoint: string; keys: { p256dh: string; auth: string } },
  ): Promise<void> {
    const endpointHash = pushRepository.hashEndpoint(input.endpoint);

    await pushRepository.put({
      userId: ctx.userId,
      endpoint: input.endpoint,
      endpointHash,
      keys: input.keys,
      createdAt: new Date().toISOString(),
    });
  },

  async getUnreadCount(ctx: AuthContext): Promise<{ count: number }> {
    const count = await notificationRepository.getUnreadCount(ctx.userId, ctx.workspaceId);
    return { count };
  },

  // S19.04: Generate signed unsubscribe token for email headers
  generateUnsubscribeToken(userId: string, workspaceId: string): string {
    return jwt.sign(
      { sub: userId, ws: workspaceId, purpose: 'unsubscribe' },
      env.JWT_PRIVATE_KEY.replace(/\\n/g, '\n'),
      { algorithm: 'ES256', expiresIn: '90d' },
    );
  },

  // S19.04: One-click email unsubscribe (no auth — token-based)
  async unsubscribe(token: string): Promise<void> {
    try {
      const payload = jwt.verify(
        token,
        env.JWT_PUBLIC_KEY.replace(/\\n/g, '\n'),
        { algorithms: ['ES256'] },
      ) as { sub: string; ws: string; purpose: string };

      if (payload.purpose !== 'unsubscribe') {
        throw new Error('Invalid token purpose');
      }

      // Set all email preferences to 'off' for this user+workspace
      const existing = await notificationRepository.getPreferences(payload.sub, payload.ws);
      const current = existing ?? {
        userId: payload.sub,
        workspaceId: payload.ws,
        preferences: { ...DEFAULT_PREFERENCES },
        quietHours: { ...DEFAULT_QUIET_HOURS },
        sound: false,
        updatedAt: new Date().toISOString(),
      };

      for (const key of Object.keys(current.preferences)) {
        if ((CRITICAL_TYPES as ReadonlySet<string>).has(key)) continue;
        current.preferences[key] = { ...current.preferences[key], email: 'off' };
      }

      current.updatedAt = new Date().toISOString();
      await notificationRepository.upsertPreferences(current);

      logger.info('User unsubscribed via email link', { userId: payload.sub, workspaceId: payload.ws });
    } catch (err) {
      logger.warn('Invalid unsubscribe token', { err });
      throw new Error('Invalid or expired unsubscribe link');
    }
  },
};
