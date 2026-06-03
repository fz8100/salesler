/**
 * Update the tier for a workspace owned by a given email.
 * Usage: npm run set-tier -- <email> <tier>
 * Example: npm run set-tier -- user@example.com pro
 * Valid tiers: free | solo | pro | team
 */
import 'dotenv/config';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';

const [,, email, tier] = process.argv;

if (!email || !tier) {
  console.error('Usage: npm run set-tier -- <email> <tier>');
  console.error('Valid tiers: free | solo | pro | team');
  process.exit(1);
}

if (!['free', 'solo', 'pro', 'team'].includes(tier)) {
  console.error(`Invalid tier "${tier}". Must be one of: free, solo, pro, team`);
  process.exit(1);
}

const TABLE = process.env.MAIN_TABLE;
if (!TABLE) {
  console.error('MAIN_TABLE env var is not set. Make sure .env is loaded.');
  process.exit(1);
}

const client = DynamoDBDocumentClient.from(
  new DynamoDBClient({ region: process.env.AWS_REGION ?? 'us-east-1' }),
);

async function run() {
  // 1. Find user by email via GSI5
  const userResult = await client.send(new QueryCommand({
    TableName: TABLE,
    IndexName: 'GSI5',
    KeyConditionExpression: 'GSI5PK = :pk AND GSI5SK = :sk',
    ExpressionAttributeValues: {
      ':pk': `EMAIL#${email}`,
      ':sk': 'PROFILE',
    },
  }));

  const user = userResult.Items?.[0];
  if (!user) {
    console.error(`No user found with email: ${email}`);
    process.exit(1);
  }
  console.log(`Found user: ${user['userId']} (${user['email']})`);

  // 2. Find their workspace memberships via GSI1
  const membershipResult = await client.send(new QueryCommand({
    TableName: TABLE,
    IndexName: 'GSI1',
    KeyConditionExpression: 'GSI1PK = :pk AND begins_with(GSI1SK, :prefix)',
    ExpressionAttributeValues: {
      ':pk': `USER#${user['userId']}`,
      ':prefix': 'WORKSPACE#',
    },
  }));

  const memberships = membershipResult.Items ?? [];
  if (memberships.length === 0) {
    console.error(`User has no workspace memberships.`);
    process.exit(1);
  }

  // Use the owner membership if available, otherwise first membership
  const ownerMembership = memberships.find((m) => m['role'] === 'owner') ?? memberships[0]!;
  const workspaceId: string = ownerMembership['workspaceId'];
  console.log(`Found workspace: ${workspaceId} (role: ${ownerMembership['role']})`);

  // 3. Update the tier directly on the workspace record
  await client.send(new UpdateCommand({
    TableName: TABLE,
    Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
    UpdateExpression: 'SET #tier = :tier, #updatedAt = :updatedAt',
    ExpressionAttributeNames: {
      '#tier': 'tier',
      '#updatedAt': 'updatedAt',
    },
    ExpressionAttributeValues: {
      ':tier': tier,
      ':updatedAt': new Date().toISOString(),
    },
  }));

  console.log(`\nWorkspace ${workspaceId} tier updated to "${tier}" successfully.`);
  console.log('Log out and back in (or wait for token refresh) for the change to take effect.');
}

run().catch((err) => {
  console.error('Script failed:', err);
  process.exit(1);
});
