import type { AuthContext } from '@/features/auth/auth.types';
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
      notificationRepository.list(ctx.userId, opts),
      notificationRepository.getUnreadCount(ctx.userId),
    ]);

    // Filter to current workspace
    const filtered = result.items.filter(
      (n) => n.workspaceId === ctx.workspaceId,
    );

    return {
      notifications: filtered,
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
    const count = await notificationRepository.getUnreadCount(ctx.userId);
    return { count };
  },
};
