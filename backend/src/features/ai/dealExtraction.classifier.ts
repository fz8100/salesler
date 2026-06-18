import { z } from 'zod';
import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { recordUsage } from './usage.service';
import {
  EXTRACTION_SYSTEM_PROMPT,
  EXTRACTION_PROMPT_VERSION,
} from './classification.prompts';
import { stagesRepository } from '@/features/deals/stages.repository';

const ExtractionSchema = z.object({
  dealName: z.string().max(200),
  company: z.object({
    name: z.string().nullable(),
    domain: z.string().nullable(),
  }),
  primaryContact: z.object({
    email: z.string().email(),
    firstName: z.string(),
    lastName: z.string(),
    title: z.string().nullable(),
  }),
  stage: z.string().max(100),
  value: z.number().nullable(),
  summary: z.string().max(500),
  confidence: z.number().min(0).max(1),
  isNewDeal: z.boolean(),
});

export type DealExtractionResult = z.infer<typeof ExtractionSchema>;

export interface ExtractDealInput {
  workspaceId: string;
  emailId: string;
  messageId: string;
  threadId: string;
  from: string;
  fromName?: string;
  subject: string;
  bodyText?: string;
  integrationEmail: string;
}

export async function classifyDealFromEmail(input: ExtractDealInput): Promise<DealExtractionResult> {
  const bodyTruncated = (input.bodyText ?? '').slice(0, 2000);

  // H-43: Fetch workspace stages dynamically for the AI tool schema
  const wsStagesRecord = await stagesRepository.get(input.workspaceId);
  const wsStageNames = wsStagesRecord.stages
    .filter((s) => !s.isTerminal)
    .map((s) => s.id);

  const userContent = [
    `Thread subject: ${input.subject}`,
    '',
    'Email:',
    `From: ${input.from}${input.fromName ? ` (${input.fromName})` : ''}`,
    `Body: ${bodyTruncated || '(empty)'}`,
  ].join('\n');

  const response = await anthropic.messages.create({
    model: MODELS.HAIKU,
    max_tokens: 400,
    system: [
      {
        type: 'text',
        text: EXTRACTION_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ],
    tools: [
      {
        name: 'extract_deal',
        description: 'Extract sales deal information from this email',
        input_schema: {
          type: 'object',
          properties: {
            dealName: { type: 'string', description: 'Suggested deal name: "[Company] — [topic]"' },
            company: {
              type: 'object',
              properties: {
                name: { type: ['string', 'null'] },
                domain: { type: ['string', 'null'], description: 'Email domain e.g. acme.com' },
              },
              required: ['name', 'domain'],
            },
            primaryContact: {
              type: 'object',
              properties: {
                email: { type: 'string' },
                firstName: { type: 'string' },
                lastName: { type: 'string' },
                title: { type: ['string', 'null'] },
              },
              required: ['email', 'firstName', 'lastName', 'title'],
            },
            stage: {
              type: 'string',
              ...(wsStageNames.length > 0 ? { enum: wsStageNames } : {}),
              description: `Estimated pipeline stage based on email content. Available stages: ${wsStageNames.join(', ')}`,
            },
            value: { type: ['number', 'null'], description: 'Deal value in dollars ONLY if an explicit monetary amount is stated in the email (e.g. "$10,000", "10k budget"). Must be null if no specific amount is mentioned — never guess or estimate.' },
            summary: { type: 'string', description: 'One-sentence deal summary' },
            confidence: { type: 'number', description: '0.0-1.0 confidence in extraction accuracy' },
            isNewDeal: { type: 'boolean', description: 'Whether this should be a brand-new deal' },
          },
          required: ['dealName', 'company', 'primaryContact', 'stage', 'value', 'summary', 'confidence', 'isNewDeal'],
        },
      },
    ],
    tool_choice: { type: 'tool', name: 'extract_deal' },
    messages: [{ role: 'user', content: userContent }],
  });

  const toolUse = response.content.find((b) => b.type === 'tool_use');
  if (!toolUse || toolUse.type !== 'tool_use') {
    throw new Error('No tool use in extraction response');
  }

  const extraction = ExtractionSchema.parse(toolUse.input);

  recordUsage({
    workspaceId: input.workspaceId,
    feature: 'deal_extraction',
    model: MODELS.HAIKU,
    usage: {
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
      cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
    },
  }).catch((err: unknown) => { logger.warn('Failed to record AI usage', { err }); });

  logger.info('Deal extraction complete', {
    workspaceId: input.workspaceId,
    emailId: input.emailId,
    extractedStage: extraction.stage,
    confidence: extraction.confidence,
    promptVersion: EXTRACTION_PROMPT_VERSION,
  });

  return extraction;
}
