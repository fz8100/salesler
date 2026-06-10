import { randomUUID } from 'node:crypto';
import { logger } from '@/lib/logger';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { sesService } from '@/lib/ses';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { userRepository } from '@/features/auth/auth.repository';
import { notificationRepository } from './notification.repository';
import { pushRepository } from './push.repository';
import { pushService } from './push.service';
import {
  CRITICAL_TYPES,
  DEFAULT_PREFERENCES,
  DEFAULT_QUIET_HOURS,
} from './notification.types';
import type {
  DispatchPayload,
  ChannelPreference,
  NotificationRecord,
  QuietHours,
} from './notification.types';

/**
 * Dispatch a notification to multiple recipients across all enabled channels.
 * Fire-and-forget — never throws (logs errors instead).
 */
export async function dispatchNotification(payload: DispatchPayload): Promise<void> {
  for (const userId of payload.recipientUserIds) {
    try {
      await dispatchToUser(userId, payload);
    } catch (err) {
      logger.error('Notification dispatch failed for user', err, {
        userId,
        type: payload.type,
      });
    }
  }
}

async function dispatchToUser(
  userId: string,
  payload: DispatchPayload,
): Promise<void> {
  // Idempotency check
  if (payload.idempotencyKey) {
    const existing = await notificationRepository.findByIdempotencyKey(
      userId,
      payload.idempotencyKey,
    );
    if (existing) return;
  }

  // Load user preferences
  const prefsRecord = await notificationRepository.getPreferences(
    userId,
    payload.workspaceId,
  );
  const prefs = prefsRecord?.preferences ?? DEFAULT_PREFERENCES;
  const quietHours = prefsRecord?.quietHours ?? DEFAULT_QUIET_HOURS;
  const isCritical = CRITICAL_TYPES.has(payload.type);

  // Determine channel settings (critical types always enabled)
  const channelPref: ChannelPreference = isCritical
    ? { inApp: true, email: 'realtime' }
    : prefs[payload.type] ?? { inApp: true, email: 'off' };

  const inQuiet = isInQuietHours(quietHours);

  // ── In-App ──
  if (channelPref.inApp || isCritical) {
    const now = new Date().toISOString();
    const notif: NotificationRecord = {
      notificationId: randomUUID(),
      userId,
      workspaceId: payload.workspaceId,
      type: payload.type,
      title: payload.title,
      body: payload.body,
      linkUrl: payload.linkUrl,
      metadata: payload.metadata,
      read: false,
      idempotencyKey: payload.idempotencyKey,
      createdAt: now,
      ttl: Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60,
    };

    await notificationRepository.create(notif);

    // Broadcast via WebSocket (skip toast if in quiet hours)
    await publishRealtimeEvent([`user:${userId}`], {
      type: REALTIME_EVENTS.NOTIFICATION_CREATED,
      notification: {
        notificationId: notif.notificationId,
        type: notif.type,
        title: notif.title,
        body: notif.body,
        linkUrl: notif.linkUrl,
        metadata: notif.metadata,
        createdAt: notif.createdAt,
      },
      showToast: !inQuiet || isCritical,
    }).catch((err) =>
      logger.warn('Failed to broadcast notification', { userId, err }),
    );
  }

  // ── Push ──
  const pushEnabled = (channelPref as { push?: boolean }).push !== false;
  if ((pushEnabled && channelPref.inApp) || isCritical) {
    if (!inQuiet || isCritical) {
      pushService
        .sendToUser(userId, {
          title: payload.title,
          body: payload.body,
          url: payload.linkUrl,
          tag: `${payload.type}:${payload.idempotencyKey ?? randomUUID()}`,
        })
        .catch((err) =>
          logger.warn('Failed to send push notification', { userId, err }),
        );
    }
  }

  // ── Email ──
  if (channelPref.email !== 'off' || isCritical) {
    if ((channelPref.email === 'digest' || channelPref.email === 'weekly') && !isCritical) {
      await pushRepository.enqueueDigest(userId, payload.workspaceId, {
        type: payload.type,
        title: payload.title,
        body: payload.body,
        linkUrl: payload.linkUrl,
        metadata: payload.metadata,
        createdAt: new Date().toISOString(),
      });
    } else {
      // Realtime email (or critical)
      if (inQuiet && !isCritical) {
        await pushRepository.enqueueDigest(userId, payload.workspaceId, {
          type: payload.type,
          title: payload.title,
          body: payload.body,
          linkUrl: payload.linkUrl,
          createdAt: new Date().toISOString(),
        });
      } else {
        await sendNotificationEmail(userId, payload);
      }
    }
  }

  // ── Slack ── (already built in Sprint 18, reuse notifySlack)
  // Slack notifications are handled at the service level when events fire
}

async function sendNotificationEmail(
  userId: string,
  payload: DispatchPayload,
): Promise<void> {
  try {
    const user = await userRepository.getById(userId);
    if (!user?.email) return;

    const html = sesService.templates.notification({
      name: user.name,
      title: payload.title,
      body: payload.body,
      linkUrl: payload.linkUrl,
    });

    await sesService.sendEmail({
      to: user.email,
      subject: payload.title,
      html,
      from: sesService.NOTIFICATION_FROM_EMAIL,
    });
  } catch (err) {
    logger.warn('Failed to send notification email', { userId, err });
  }
}

function isInQuietHours(qh: QuietHours): boolean {
  if (!qh.enabled) return false;
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: qh.timezone,
      hour: 'numeric',
      hour12: false,
    });
    const parts = formatter.formatToParts(now);
    const hourPart = parts.find((p) => p.type === 'hour');
    const currentHour = parseInt(hourPart?.value ?? '0', 10);

    if (qh.startHour > qh.endHour) {
      // Overnight quiet hours (e.g., 20:00 - 08:00)
      return currentHour >= qh.startHour || currentHour < qh.endHour;
    }
    return currentHour >= qh.startHour && currentHour < qh.endHour;
  } catch {
    return false;
  }
}
