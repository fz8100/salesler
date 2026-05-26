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
