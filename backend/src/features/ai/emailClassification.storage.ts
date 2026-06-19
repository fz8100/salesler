import { ulid } from 'ulid';
import { MODELS } from '@/lib/ai';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { CLASSIFICATION_PROMPT_VERSION } from './classification.prompts';
import type { ClassificationResult } from './emailClassification.types';

interface StoredClassification {
  emailMessageId: string;
  classified: 'sales' | 'not_sales';
  confidence: number;
  category: string;
  classifiedAt: string;
  model: string;
  costCents: number;
  promptVersion: string;
  // TTL 90 days
  expiresAt?: number;
}

// Check if we've already classified this email (idempotency)
async function getStoredClassification(
  workspaceId: string,
  emailMessageId: string,
): Promise<StoredClassification | null> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      // M-12: PK = WS#<workspaceId>, SK = CLASSIFICATION#<emailMessageId>
      // '#' delimits entity prefix from ID to support begins_with() queries
      Key: { PK: `WS#${workspaceId}`, SK: `CLASSIFICATION#${emailMessageId}` },
    }),
  );
  return (result.Item as StoredClassification) ?? null;
}

async function getWorkspaceTierForRetention(workspaceId: string): Promise<string> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'PROFILE' },
      ProjectionExpression: 'tier',
    }),
  );
  return ((result.Item as { tier?: string } | undefined)?.tier) ?? 'free';
}

async function storeClassification(
  workspaceId: string,
  emailMessageId: string,
  result: ClassificationResult,
  costCents: number,
  model?: string,
): Promise<void> {
  const now = new Date();

  // PK = WS#<workspaceId>, SK = CLASSIFICATION#<emailMessageId>
  const item: StoredClassification & { PK: string; SK: string } = {
    PK: `WS#${workspaceId}`,
    SK: `CLASSIFICATION#${emailMessageId}`,
    emailMessageId,
    classified: result.isSales ? 'sales' : 'not_sales',
    confidence: result.confidence,
    category: result.category,
    classifiedAt: now.toISOString(),
    model: model ?? MODELS.HAIKU,
    costCents,
    promptVersion: CLASSIFICATION_PROMPT_VERSION,
  };

  // Free tier: 90-day retention via DDB TTL. Solo/Team: unlimited (no TTL)
  const tier = await getWorkspaceTierForRetention(workspaceId);
  if (tier === 'free') {
    item.expiresAt = Math.floor(now.getTime() / 1000) + 90 * 24 * 3600;
  }

  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: item,
      ConditionExpression: 'attribute_not_exists(PK)', // idempotent
    }),
  ).catch((err: unknown) => {
    // Ignore ConditionalCheckFailedException — already classified
    if ((err as { name?: string }).name !== 'ConditionalCheckFailedException') throw err;
  });
}

async function storeFeedback(opts: {
  workspaceId: string;
  emailMessageId: string;
  originalClassification: 'sales' | 'not_sales';
  userCorrection: 'sales' | 'not_sales';
  userId: string;
}): Promise<void> {
  const now = new Date();
  const expiresAt = Math.floor(now.getTime() / 1000) + 365 * 24 * 3600;
  const id = ulid();

  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: {
        // PK = WS#<workspaceId>, SK = FEEDBACK#<timestamp>#<ulid>
        // The timestamp+ulid combo provides chronological ordering and uniqueness
        PK: `WS#${opts.workspaceId}`,
        SK: `FEEDBACK#${now.toISOString()}#${id}`,
        emailMessageId: opts.emailMessageId,
        originalClassification: opts.originalClassification,
        userCorrection: opts.userCorrection,
        userId: opts.userId,
        createdAt: now.toISOString(),
        expiresAt,
      },
    }),
  );

  logger.info('Classifier feedback stored', {
    workspaceId: opts.workspaceId,
    emailMessageId: opts.emailMessageId,
    originalClassification: opts.originalClassification,
    userCorrection: opts.userCorrection,
  });
}

export type { StoredClassification };
export { getStoredClassification, getWorkspaceTierForRetention, storeClassification, storeFeedback };
