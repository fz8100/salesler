import { z } from 'zod';
import { ulid } from 'ulid';
import { anthropic, MODELS } from '@/lib/ai';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { recordUsage } from './usage.service';
import {
  CLASSIFICATION_SYSTEM_PROMPT,
  CLASSIFICATION_PROMPT_VERSION,
  SKIP_SENDER_PATTERNS,
} from './classification.prompts';

const ClassificationSchema = z.object({
  isSales: z.boolean(),
  confidence: z.number().min(0).max(1),
  category: z.enum(['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales']),
  reasoning: z.string(),
});

export type ClassificationResult = z.infer<typeof ClassificationSchema>;

interface ClassifyEmailInput {
  workspaceId: string;
  emailMessageId: string;
  from: string;
  fromName?: string;
  to: string[];
  subject: string;
  bodyText?: string;
  integrationEmail: string; // user's own email — used to determine their domain
}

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
  expiresAt: number;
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

async function storeClassification(
  workspaceId: string,
  emailMessageId: string,
  result: ClassificationResult,
  costCents: number,
): Promise<void> {
  const now = new Date();
  // 90 day TTL
  const expiresAt = Math.floor(now.getTime() / 1000) + 90 * 24 * 3600;

  // PK = WS#<workspaceId>, SK = CLASSIFICATION#<emailMessageId>
  const item: StoredClassification & { PK: string; SK: string } = {
    PK: `WS#${workspaceId}`,
    SK: `CLASSIFICATION#${emailMessageId}`,
    emailMessageId,
    classified: result.isSales ? 'sales' : 'not_sales',
    confidence: result.confidence,
    category: result.category,
    classifiedAt: now.toISOString(),
    model: MODELS.HAIKU,
    costCents,
    promptVersion: CLASSIFICATION_PROMPT_VERSION,
    expiresAt,
  };

  await ddb.send(
    new PutCommand({
      TableName: TABLE,
      Item: item,
      ConditionExpression: 'attribute_not_exists(PK)', // idempotent
    }),
  ).catch((err) => {
    // Ignore ConditionalCheckFailedException — already classified
    if ((err as { name?: string }).name !== 'ConditionalCheckFailedException') throw err;
  });
}

function shouldSkipClassification(
  from: string,
  fromDomain: string,
  userDomain: string,
): { skip: boolean; reason: string } {
  // Skip internal emails
  if (fromDomain === userDomain) {
    return { skip: true, reason: 'internal_email' };
  }

  // Skip known no-reply patterns
  for (const pattern of SKIP_SENDER_PATTERNS) {
    if (pattern.test(from)) {
      return { skip: true, reason: 'skip_pattern' };
    }
  }

  return { skip: false, reason: '' };
}

export const emailClassificationService = {
  async classifyEmail(input: ClassifyEmailInput): Promise<ClassificationResult & { skipped?: boolean }> {
    // Idempotency check
    const existing = await getStoredClassification(input.workspaceId, input.emailMessageId);
    if (existing) {
      logger.info('Email already classified — reusing', {
        workspaceId: input.workspaceId,
        emailMessageId: input.emailMessageId,
        classified: existing.classified,
      });
      return {
        isSales: existing.classified === 'sales',
        confidence: existing.confidence,
        category: existing.category as ClassificationResult['category'],
        reasoning: 'cached',
      };
    }

    // M-45: Strip angle brackets before splitting on '@'.
    // The `from` field may be "Name <email@example.com>" — extract just the email part.
    const fromEmail = input.from.includes('<')
      ? (input.from.match(/<([^>]+)>/)?.[1] ?? input.from)
      : input.from;
    const fromDomain = fromEmail.split('@')[1]?.toLowerCase() ?? '';
    const userDomain = input.integrationEmail.split('@')[1]?.toLowerCase() ?? '';

    // Skip patterns — no AI call, no cost
    const { skip, reason } = shouldSkipClassification(fromEmail, fromDomain, userDomain);
    if (skip) {
      logger.info('Email classification skipped', {
        workspaceId: input.workspaceId,
        emailMessageId: input.emailMessageId,
        reason,
      });
      const notSales: ClassificationResult = {
        isSales: false,
        confidence: 1,
        category: 'not_sales',
        reasoning: reason,
      };
      await storeClassification(input.workspaceId, input.emailMessageId, notSales, 0);
      return { ...notSales, skipped: true };
    }

    // Truncate body to 2000 chars (cost optimization per spec)
    const bodyTruncated = (input.bodyText ?? '').slice(0, 2000);

    const userContent = [
      `From: ${input.from}${input.fromName ? ` (${input.fromName})` : ''}`,
      `To: ${input.to.join(', ')}`,
      `Subject: ${input.subject}`,
      `User domain (for internal detection): ${userDomain}`,
      '',
      'Body:',
      bodyTruncated || '(empty)',
    ].join('\n');

    const response = await anthropic.messages.create({
      model: MODELS.HAIKU,
      max_tokens: 200,
      system: [
        {
          type: 'text',
          text: CLASSIFICATION_SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      tools: [
        {
          name: 'classify_email',
          description: 'Classify whether this email is sales-related',
          input_schema: {
            type: 'object',
            properties: {
              isSales: { type: 'boolean', description: 'True if this is a sales-related email' },
              confidence: { type: 'number', description: '0.0 to 1.0 confidence score' },
              category: {
                type: 'string',
                enum: ['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales'],
              },
              reasoning: { type: 'string', description: 'One-sentence explanation' },
            },
            required: ['isSales', 'confidence', 'category', 'reasoning'],
          },
        },
      ],
      tool_choice: { type: 'tool', name: 'classify_email' },
      messages: [{ role: 'user', content: userContent }],
    });

    const toolUse = response.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('No tool use in classification response');
    }

    const result = ClassificationSchema.parse(toolUse.input);

    // Record usage + cost (fire-and-forget — don't fail classification if tracking fails)
    recordUsage({
      workspaceId: input.workspaceId,
      feature: 'email_classification',
      model: MODELS.HAIKU,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
        cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
      },
    }).catch((err) => logger.warn('Failed to record AI usage', { err }));

    // Store for idempotency (approximate cost — precise after usage tracking)
    await storeClassification(input.workspaceId, input.emailMessageId, result, 0);

    logger.info('Email classified', {
      workspaceId: input.workspaceId,
      emailMessageId: input.emailMessageId,
      isSales: result.isSales,
      confidence: result.confidence,
      category: result.category,
    });

    return result;
  },

  async storeFeedback(opts: {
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
  },
};
