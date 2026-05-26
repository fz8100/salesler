import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { env } from './env';

const client = new DynamoDBClient({ region: env.AWS_REGION });

export const ddb = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true, convertEmptyValues: false },
});

export const TABLE = env.MAIN_TABLE;

/**
 * Strips DDB internal fields before returning items to clients.
 * Never return PK, SK, GSI keys, or _search to the API caller.
 */
export function stripDdbFields<T extends Record<string, unknown>>(
  item: T,
): Omit<T, 'PK' | 'SK' | '_search'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { PK, SK, _search, ...rest } = item;
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (k.startsWith('GSI') && (k.endsWith('PK') || k.endsWith('SK'))) continue;
    cleaned[k] = v;
  }
  return cleaned as Omit<T, 'PK' | 'SK' | '_search'>;
}
