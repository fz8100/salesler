import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { recordUsage } from './usage.service';
import { checkRateLimit } from '@/lib/rateLimit';
import { CLASSIFICATION_SYSTEM_PROMPT } from './classification.prompts';
import { ClassificationSchema, type ClassificationResult, type ClassifyEmailInput } from './emailClassification.types';
import { getStoredClassification, storeClassification } from './emailClassification.storage';
import {
  extractFromEmail,
  shouldSkipClassification,
  formatEmailForClassification,
  CLASSIFICATION_BATCH_SIZE,
} from './emailClassification.filters';
import { classifyBatchChunk } from './emailClassification.batch';

export async function classifyEmail(
  input: ClassifyEmailInput,
): Promise<ClassificationResult & { skipped?: boolean }> {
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

  // Skip newsletter/bulk emails — no AI call, no cost
  if (input.isLikelyNewsletter) {
    logger.info('Email classification skipped — newsletter/bulk', {
      workspaceId: input.workspaceId,
      emailMessageId: input.emailMessageId,
    });
    const notSales: ClassificationResult = {
      isSales: false,
      confidence: 1,
      category: 'promotional',
      reasoning: 'newsletter_or_bulk_email',
    };
    await storeClassification(input.workspaceId, input.emailMessageId, notSales, 0);
    return { ...notSales, skipped: true };
  }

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
              enum: ['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales', 'promotional'],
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
  }).catch((err: unknown) => { logger.warn('Failed to record AI usage', { err }); });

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
}

export async function classifyEmailBatch(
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

    // Skip newsletter/bulk emails — no AI call, no cost
    if (input.isLikelyNewsletter) {
      logger.info('Email classification skipped — newsletter/bulk', {
        workspaceId,
        emailMessageId: input.emailMessageId,
      });
      const notSales: ClassificationResult = {
        isSales: false,
        confidence: 1,
        category: 'promotional',
        reasoning: 'newsletter_or_bulk_email',
      };
      await storeClassification(workspaceId, input.emailMessageId, notSales, 0);
      results.set(input.emailMessageId, { ...notSales, skipped: true });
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
}
