import webpush from 'web-push';
import { env } from '@/lib/env';
import { logger } from '@/lib/logger';
import { pushRepository } from './push.repository';

// Lazy-init VAPID config once
let vapidConfigured = false;

function ensureVapid(): void {
  if (vapidConfigured) return;
  webpush.setVapidDetails(
    env.VAPID_SUBJECT,
    env.VAPID_PUBLIC_KEY,
    env.VAPID_PRIVATE_KEY,
  );
  vapidConfigured = true;
}

interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export const pushService = {
  async sendToUser(userId: string, payload: PushPayload): Promise<void> {
    ensureVapid();

    const subscriptions = await pushRepository.list(userId);
    if (subscriptions.length === 0) return;

    const data = JSON.stringify(payload);

    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth },
            },
            data,
            { TTL: 3600 },
          );
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          // 404 or 410 means subscription expired — remove it
          if (status === 404 || status === 410) {
            await pushRepository.delete(
              userId,
              sub.endpointHash,
            );
            logger.info('Removed expired push subscription', {
              userId,
              endpointHash: sub.endpointHash,
            });
          } else {
            throw err;
          }
        }
      }),
    );

    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed > 0) {
      logger.warn('Push notification partial failure', {
        userId,
        total: subscriptions.length,
        failed,
      });
    }
  },
};
