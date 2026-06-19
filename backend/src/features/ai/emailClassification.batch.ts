import { logger } from '@/lib/logger';
import { recordUsage } from './usage.service';
import { classifyEmailWithFallback } from '@/lib/deepseek';
import { CLASSIFICATION_SYSTEM_PROMPT } from './classification.prompts';
import { BatchClassificationSchema, type ClassificationResult, type ClassifyEmailInput } from './emailClassification.types';
import { storeClassification } from './emailClassification.storage';
import { formatEmailForClassification } from './emailClassification.filters';

/**
 * Send a single batch of emails to the API and parse the response.
 * Each email is given a numeric index (1-based) so the model can
 * reference them unambiguously in the response.
 */
export async function classifyBatchChunk(
  workspaceId: string,
  batch: ClassifyEmailInput[],
): Promise<Map<string, ClassificationResult>> {
  const emailBlocks = batch.map((input, idx) => {
    const formatted = formatEmailForClassification(input);
    return `--- Email ${String(idx + 1)} ---\n${formatted}`;
  });

  const userContent = emailBlocks.join('\n\n');

  const { result: batchInput, usage, model } = await classifyEmailWithFallback({
    systemPrompt: CLASSIFICATION_SYSTEM_PROMPT,
    userContent,
    tools: [{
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
                  enum: ['lead', 'negotiation', 'scheduling', 'proposal', 'customer_question', 'not_sales', 'promotional'],
                },
                reasoning: { type: 'string', description: 'One-sentence explanation' },
              },
              required: ['emailIndex', 'isSales', 'confidence', 'category', 'reasoning'],
            },
          },
        },
        required: ['results'],
      },
    }],
    toolChoice: 'classify_emails',
    maxTokens: 150 * batch.length,
  });

  const parsed = BatchClassificationSchema.safeParse(batchInput);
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
    model,
    usage,
  }).catch((err: unknown) => { logger.warn('Failed to record AI usage', { err }); });

  // Map results back to emailMessageIds and store
  const resultMap = new Map<string, ClassificationResult>();

  for (const r of parsed.data.results) {
    const emailInput = batch[r.emailIndex - 1]; // 1-based -> 0-based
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
    await storeClassification(workspaceId, emailInput.emailMessageId, result, 0, model);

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
      await storeClassification(workspaceId, input.emailMessageId, fallback, 0, model);
    }
  }

  return resultMap;
}
