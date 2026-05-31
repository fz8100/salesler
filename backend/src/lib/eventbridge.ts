import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { env } from './env';

const client = new EventBridgeClient({ region: env.AWS_REGION });

export async function publishEvent<T extends Record<string, unknown>>(
  type: string,
  detail: T,
): Promise<void> {
  await client.send(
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
 * Persist first, then broadcast — clients who reconnect will replay from the log.
 * channels: e.g. ['workspace:ws_01...', 'user:usr_01...']
 */
export async function publishRealtimeEvent(
  channels: string[],
  payload: { type: string; [k: string]: unknown },
): Promise<void> {
  await client.send(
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
