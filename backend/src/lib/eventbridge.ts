import { EventEmitter } from 'node:events';
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { env } from './env';
import { logger } from './logger';

// ── Local dev bus ─────────────────────────────────────────────────
// When STAGE=dev, events are emitted here instead of going to AWS.
// src/dev.ts subscribes to this bus and routes events to the ai-worker
// handler directly, so the full pipeline works without a deployed Lambda.
export const localEventBus = new EventEmitter();

const IS_LOCAL = env.STAGE === 'dev';

const client = IS_LOCAL
  ? null
  : new EventBridgeClient({ region: env.AWS_REGION });

export async function publishEvent<T extends Record<string, unknown>>(
  type: string,
  detail: T,
): Promise<void> {
  if (IS_LOCAL) {
    const source = `app.${type.split('.')[0]}`;
    logger.debug('[local-bus] publishEvent', { source, type });
    // Emit on next tick so the caller isnishes before the handler runs
    setImmediate(() => localEventBus.emit('event', { source, detailType: type, detail }));
    return;
  }

  await client!.send(
    new PutEventsCommand({
      Entries: [
        {
          Source: `app.${type.split('.')[0]}`,
          DetailType: type,
          Detail: JSON.stringify(detail),
          EventBusName: env.EVENT_BUS_NAME,
        },
      ],
    }),
  );
}

/**
 * Publish a real-time broadcast event consumed by the wsBroadcaster Lambda.
 * In local dev this is a no-op — the WebSocket stack is not running locally
 * and WS_API_ENDPOINT is unset, so real-time pushes are silently dropped.
 * Pages still work correctly; they just won't receive live updates until
 * the next poll / page interaction.
 */
export async function publishRealtimeEvent(
  channels: string[],
  payload: { type: string; [k: string]: unknown },
): Promise<void> {
  if (IS_LOCAL) {
    logger.debug('[local-bus] publishRealtimeEvent (no-op in dev)', {
      channels,
      type: payload.type,
    });
    return;
  }

  await client!.send(
    new PutEventsCommand({
      Entries: [
        {
          Source: 'app.realtime_broadcast',
          DetailType: 'realtime_broadcast',
          Detail: JSON.stringify({ channels, payload }),
          EventBusName: env.EVENT_BUS_NAME,
        },
      ],
    }),
  );
}
