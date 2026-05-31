import type { APIGatewayProxyWebsocketHandlerV2 } from 'aws-lambda';
import { ddb, TABLE } from '@/lib/ddb';
import { QueryCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { logger } from '@/lib/logger';

export const handler: APIGatewayProxyWebsocketHandlerV2 = async (event) => {
  const connectionId = event.requestContext.connectionId;

  try {
    // 1. Find all CHANSUB# forward pointers for this connection
    const subResult = await ddb.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': `CONN#${connectionId}`,
          ':prefix': 'CHANSUB#',
        },
        ProjectionExpression: 'SK, channel',
      }),
    );

    const subscriptions = (subResult.Items ?? []) as { SK: string; channel: string }[];

    // 2. Batch delete all records: META + forward CHANSUB# + reverse CHANSUB# pointers
    const toDelete: { PK: string; SK: string }[] = [
      // Main metadata record
      { PK: `CONN#${connectionId}`, SK: 'META' },
      // Forward pointers
      ...subscriptions.map((s) => ({ PK: `CONN#${connectionId}`, SK: s.SK })),
      // Reverse pointers
      ...subscriptions.map((s) => ({ PK: `CHANSUB#${s.channel}`, SK: `CONN#${connectionId}` })),
    ];

    // BatchWriteItem supports up to 25 items per call
    const chunks = chunkArray(toDelete, 25);
    await Promise.all(
      chunks.map((chunk) =>
        ddb.send(
          new BatchWriteCommand({
            RequestItems: {
              [TABLE]: chunk.map((key) => ({ DeleteRequest: { Key: key } })),
            },
          }),
        ),
      ),
    );

    logger.info('WS disconnected', { connectionId, channelsCleaned: subscriptions.length });
    return { statusCode: 200, body: 'Disconnected' };
  } catch (err) {
    // Still return 200 — API Gateway doesn't retry $disconnect
    logger.error('WS disconnect cleanup failed', err, { connectionId });
    return { statusCode: 200, body: 'Disconnected' };
  }
};

function chunkArray<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}
