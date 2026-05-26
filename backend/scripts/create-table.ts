/**
 * Creates the DynamoDB single table for the given stage.
 * Usage: npm run create-table:dev   (or :prod)
 *
 * Safe to run multiple times — skips creation if table already exists.
 */
import {
  DynamoDBClient,
  CreateTableCommand,
  DescribeTableCommand,
  UpdateTimeToLiveCommand,
  waitUntilTableExists,
  BillingMode,
  StreamViewType,
  ScalarAttributeType,
  KeyType,
  ProjectionType,
} from '@aws-sdk/client-dynamodb';

const stage = process.argv[2] ?? 'dev';
const TABLE_NAME = `salesler-main-${stage}`;
const REGION = process.env['AWS_REGION'] ?? 'us-east-1';

const client = new DynamoDBClient({ region: REGION });

function makeGsi(n: number) {
  return {
    IndexName: `GSI${n}`,
    KeySchema: [
      { AttributeName: `GSI${n}PK`, KeyType: KeyType.HASH },
      { AttributeName: `GSI${n}SK`, KeyType: KeyType.RANGE },
    ],
    Projection: { ProjectionType: ProjectionType.ALL },
  };
}

async function run() {
  console.log(`Creating table: ${TABLE_NAME} in ${REGION}`);

  // Check if already exists
  try {
    const { Table } = await client.send(
      new DescribeTableCommand({ TableName: TABLE_NAME }),
    );
    console.log(`Table already exists — status: ${Table?.TableStatus ?? 'unknown'}. Skipping.`);
    return;
  } catch {
    // Table doesn't exist — proceed to create
  }

  const gsiNumbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  try {
    await client.send(
      new CreateTableCommand({
        TableName: TABLE_NAME,
        BillingMode: BillingMode.PAY_PER_REQUEST,
        AttributeDefinitions: [
          { AttributeName: 'PK', AttributeType: ScalarAttributeType.S },
          { AttributeName: 'SK', AttributeType: ScalarAttributeType.S },
          ...gsiNumbers.flatMap(n => [
            { AttributeName: `GSI${n}PK`, AttributeType: ScalarAttributeType.S },
            { AttributeName: `GSI${n}SK`, AttributeType: ScalarAttributeType.S },
          ]),
        ],
        KeySchema: [
          { AttributeName: 'PK', KeyType: KeyType.HASH },
          { AttributeName: 'SK', KeyType: KeyType.RANGE },
        ],
        GlobalSecondaryIndexes: gsiNumbers.map(makeGsi),
        StreamSpecification: {
          StreamEnabled: true,
          StreamViewType: StreamViewType.NEW_AND_OLD_IMAGES,
        },
      }),
    );

    console.log(`Table ${TABLE_NAME} created. Waiting for ACTIVE status...`);

    // Wait for table to become ACTIVE before enabling TTL
    await waitUntilTableExists({ client, maxWaitTime: 120 }, { TableName: TABLE_NAME });

    console.log(`Table ACTIVE. Enabling TTL...`);

    // TTL must be enabled via a separate call after table creation
    await client.send(
      new UpdateTimeToLiveCommand({
        TableName: TABLE_NAME,
        TimeToLiveSpecification: {
          Enabled: true,
          AttributeName: 'expiresAt',
        },
      }),
    );

    console.log(`TTL enabled on 'expiresAt' attribute.`);
    console.log(`Done. Table ${TABLE_NAME} is ready.`);
  } catch (err) {
    const errName = (err as Error).name;
    if (errName === 'ResourceInUseException') {
      console.log('Table already exists (race condition). Skipping.');
    } else {
      console.error('Failed to create table:', err);
      process.exit(1);
    }
  }
}

void run();
