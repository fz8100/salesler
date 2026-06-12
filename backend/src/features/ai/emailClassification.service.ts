import { z } from 'zod';
import { ulid } from 'ulid';
import { anthropic, MODELS } from '@/lib/ai';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';
import { recordUsage } from './usage.service';
import { checkRateLimit } from '@/lib/rateLimit';
import {
  CLASSIFICATION_SYSTEM_PROMPT,
  CLASSIFICATION_PROMPT_VERSION,
  SKIP_SENDER_PATTERNS,
  PERSONAL_DOMAINS,
} from './classification.prompts';

const ClassificationSchema = z.object({
  isSales: z.boolean(),
  confidence: z.number().min(0).max(1),
  category: z.enum(['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales']),
  reasoning: z.string(),
});

export type ClassificationResult = z.infer<typeof ClassificationSchema>;

const BatchClassificationSchema = z.object({
  results: z.array(
    z.object({
      emailIndex: z.number(),
      isSales: z.boolean(),
      confidence: z.number().min(0).max(1),
      category: z.enum(['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales']),
      reasoning: z.string(),
    }),
  ),
});

export interface ClassifyEmailInput {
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
): Promise<void> {
  const now = new Date();

  // PK = WS#<workspaceId>, SK = CLASSIFICATION#<emailMessageId>
  const item: StoredClassification & { PK: string; SK: string; expiresAt?: number } = {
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
  ).catch((err) => {
    // Ignore ConditionalCheckFailedException — already classified
    if ((err as { name?: string }).name !== 'ConditionalCheckFailedException') throw err;
  });
}

function extractFromEmail(from: string): string {
  // M-45: Strip angle brackets before splitting on '@'.
  // The `from` field may be "Name <email@example.com>" — extract just the email part.
  return from.includes('<')
    ? (from.match(/<([^>]+)>/)?.[1] ?? from)
    : from;
}

function shouldSkipClassification(
  from: string,
  fromDomain: string,
  userDomain: string,
): { skip: boolean; reason: string } {
  // Skip internal emails (same company domain), but not personal
  // domains like gmail.com where different users aren't coworkers
  if (fromDomain === userDomain && !PERSONAL_DOMAINS.has(fromDomain)) {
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

// Max emails per API call — keeps total input tokens reasonable
const CLASSIFICATION_BATCH_SIZE = 10;

// Body truncation: 500 chars is sufficient for sales/not-sales classification.
// Subject + sender carry most of the signal; the first paragraph of body
// resolves ambiguous cases. Deal extraction uses its own 2000-char limit.
const CLASSIFICATION_BODY_LIMIT = 500;

function formatEmailForClassification(
  input: { from: string; fromName?: string; subject: string; bodyText?: string },
): string {
  const bodyTruncated = (input.bodyText ?? '').slice(0, CLASSIFICATION_BODY_LIMIT);
  return [
    `From: ${input.from}${input.fromName ? ` (${input.fromName})` : ''}`,
    `Subject: ${input.subject}`,
    bodyTruncated ? `Body: ${bodyTruncated}` : '',
  ].filter(Boolean).join('\n');
}

export const emailClassificationService = {
  /**
   * Classify a single email. Used for real-time classification of individual
   * emails that arrive between sync polls.
   */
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

    const fromEmail = extractFromEmail(input.from);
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

    const userContent = formatEmailForClassification(input);

    const response = await anthropic.messages.create({
      model: MODELS.HAIKU,
      max_tokens: 200,
      system: [{ type: 'text', text: CLASSIFICATION_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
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

  /**
   * Classify a batch of emails in a single API call. Sends up to
   * CLASSIFICATION_BATCH_SIZE emails per request to amortize the system
   * prompt and tool schema overhead across all emails.
   *
   * Returns a Map of emailMessageId → ClassificationResult for all inputs
   * (including skipped and cached results).
   */
  async classifyEmailBatch(
    workspaceId: string,
    inputs: ClassifyEmailInput[],
  ): Promise<Map<string, ClassificationResult & { skipped?: boolean }>> {
    const results = new Map<string, ClassificationResult & { skipped?: boolean }>();

    // Phase 1: Filter out already-classified and skip-pattern emails (no AI cost)
    const needsClassification: ClassifyEmailInput[] = [];

    for (const input of inputs) {
      // Idempotency check
      const existing = await getStoredClassification(workspaceId, input.emailMessageId);
      if (existing) {
        results.set(input.emailMessageId, {
          isSales: existing.classified === 'sales',
          confidence: existing.confidence,
          category: existing.category as ClassificationResult['category'],
          reasoning: 'cached',
        });
        continue;
      }

      const fromEmail = extractFromEmail(input.from);
      const fromDomain = fromEmail.split('@')[1]?.toLowerCase() ?? '';
      const userDomain = input.integrationEmail.split('@')[1]?.toLowerCase() ?? '';

      const { skip, reason } = shouldSkipClassification(fromEmail, fromDomain, userDomain);
      if (skip) {
        logger.info('Email classification skipped', {
          workspaceId,
          emailMessageId: input.emailMessageId,
          reason,
        });
        const notSales: ClassificationResult = {
          isSales: false,
          confidence: 1,
          category: 'not_sales',
          reasoning: reason,
        };
        await storeClassification(workspaceId, input.emailMessageId, notSales, 0);
        results.set(input.emailMessageId, { ...notSales, skipped: true });
        continue;
      }

      needsClassification.push(input);
    }

    if (needsClassification.length === 0) {
      return results;
    }

    // S11.11: Rate-limit batch classification per workspace (max 10 batch calls per 60s)
    await checkRateLimit(`classify:batch:${workspaceId}`, 10, 60);

    // Phase 2: Batch AI classification in chunks of CLASSIFICATION_BATCH_SIZE
    for (let i = 0; i < needsClassification.length; i += CLASSIFICATION_BATCH_SIZE) {
      const batch = needsClassification.slice(i, i + CLASSIFICATION_BATCH_SIZE);

      // S11.11: Inter-chunk delay to avoid API rate limits (skip for first chunk)
      if (i > 0) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      const batchResults = await classifyBatchChunk(workspaceId, batch);

      for (const [messageId, result] of batchResults) {
        results.set(messageId, result);
      }
    }

    return results;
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

/**
 * Send a single batch of emails to the API and parse the response.
 * Each email is given a numeric index (1-based) so the model can
 * reference them unambiguously in the response.
 */
async function classifyBatchChunk(
  workspaceId: string,
  batch: ClassifyEmailInput[],
): Promise<Map<string, ClassificationResult>> {
  const emailBlocks = batch.map((input, idx) => {
    const formatted = formatEmailForClassification(input);
    return `--- Email ${idx + 1} ---\n${formatted}`;
  });

  const userContent = emailBlocks.join('\n\n');

  const response = await anthropic.messages.create({
    model: MODELS.HAIKU,
    max_tokens: 150 * batch.length,
    system: [{ type: 'text', text: CLASSIFICATION_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    tools: [
      {
        name: 'classify_emails',
        description: 'Classify each email as sales-related or not',
        input_schema: {
          type: 'object',
          properties: {
            results: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  emailIndex: { type: 'number', description: 'The email number (1-based)' },
                  isSales: { type: 'boolean' },
                  confidence: { type: 'number', description: '0.0 to 1.0' },
                  category: {
                    type: 'string',
                    enum: ['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales'],
                  },
                  reasoning: { type: 'string', description: 'One-sentence explanation' },
                },
                required: ['emailIndex', 'isSales', 'confidence', 'category', 'reasoning'],
              },
            },
          },
          required: ['results'],
        },
      },
    ],
    tool_choice: { type: 'tool', name: 'classify_emails' },
    messages: [{ role: 'user', content: userContent }],
  });

  const toolUse = response.content.find((b) => b.type === 'tool_use');
  if (!toolUse || toolUse.type !== 'tool_use') {
    throw new Error('No tool use in batch classification response');
  }

  const parsed = BatchClassificationSchema.safeParse(toolUse.input);
  if (!parsed.success) {
    logger.warn('Batch classification parse failed', {
      workspaceId,
      error: parsed.error.message,
    });
    throw new Error(`Batch classification parse failed: ${parsed.error.message}`);
  }

  // Record usage
  recordUsage({
    workspaceId,
    feature: 'email_classification',
    model: MODELS.HAIKU,
    usage: {
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_creation_input_tokens:
        'cache_creation_input_tokens' in response.usage
          ? (response.usage.cache_creation_input_tokens as number)
          : undefined,
      cache_read_input_tokens:
        'cache_read_input_tokens' in response.usage
          ? (response.usage.cache_read_input_tokens as number)
          : undefined,
    },
  }).catch((err) => logger.warn('Failed to record AI usage', { err }));

  // Map results back to emailMessageIds and store
  const resultMap = new Map<string, ClassificationResult>();

  for (const r of parsed.data.results) {
    const emailInput = batch[r.emailIndex - 1]; // 1-based → 0-based
    if (!emailInput) {
      logger.warn('Batch classification returned invalid emailIndex', {
        workspaceId,
        emailIndex: r.emailIndex,
        batchSize: batch.length,
      });
      continue;
    }

    const result: ClassificationResult = {
      isSales: r.isSales,
      confidence: r.confidence,
      category: r.category,
      reasoning: r.reasoning,
    };

    resultMap.set(emailInput.emailMessageId, result);
    await storeClassification(workspaceId, emailInput.emailMessageId, result, 0);

    logger.info('Email classified (batch)', {
      workspaceId,
      emailMessageId: emailInput.emailMessageId,
      isSales: result.isSales,
      confidence: result.confidence,
      category: result.category,
    });
  }

  // Handle emails the model didn't return results for (shouldn't happen, but be safe)
  for (const input of batch) {
    if (!resultMap.has(input.emailMessageId)) {
      logger.warn('Batch classification missing result for email', {
        workspaceId,
        emailMessageId: input.emailMessageId,
      });
      const fallback: ClassificationResult = {
        isSales: false,
        confidence: 0,
        category: 'not_sales',
        reasoning: 'missing_from_batch_response',
      };
      resultMap.set(input.emailMessageId, fallback);
      await storeClassification(workspaceId, input.emailMessageId, fallback, 0);
    }
  }

  return resultMap;
}
