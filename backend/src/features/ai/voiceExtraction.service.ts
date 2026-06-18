import { z } from 'zod';
import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { recordUsage } from './usage.service';
import { VOICE_EXTRACTION_SYSTEM_PROMPT } from './voiceExtraction.prompts';
import { dealRepository } from '@/features/deals/deal.repository';
import type { VoiceInsights } from '@/features/voice/voice.types';

const VoiceInsightsSchema = z.object({
  actionItems: z.array(z.object({
    text: z.string(),
    dueHint: z.string().optional(),
  })),
  dealUpdates: z.object({
    stage: z.string().optional(),
    value: z.number().optional(),
    blockers: z.string().optional(),
    notes: z.string(),
  }),
  sentiment: z.enum(['positive', 'neutral', 'concerning']),
  suggestedNextStep: z.string(),
});

export const voiceExtractionService = {
  async extractInsights(
    workspaceId: string,
    transcript: string,
    dealId?: string,
  ): Promise<VoiceInsights> {
    const userLines: string[] = [];

    if (dealId) {
      const deal = await dealRepository.getById(workspaceId, dealId);
      if (deal) {
        userLines.push(
          'Linked deal context:',
          `Deal: ${deal.name}`,
          `Stage: ${deal.stageName}`,
          deal.value ? `Value: $${Math.round(deal.value / 100).toLocaleString()}` : '',
          deal.contactName ? `Contact: ${deal.contactName}` : '',
          deal.companyName ? `Company: ${deal.companyName}` : '',
          '',
        );
      }
    }

    userLines.push('Memo transcript:', transcript);

    const response = await anthropic.messages.create({
      model: MODELS.SONNET,
      max_tokens: 600,
      temperature: 0.2,
      system: [
        {
          type: 'text',
          text: VOICE_EXTRACTION_SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ],
      messages: [{ role: 'user', content: userLines.filter(Boolean).join('\n') }],
    });

    const firstBlock = response.content[0];
    if (!firstBlock || firstBlock.type !== 'text') {
      throw new Error('No text content in voice extraction response');
    }

    recordUsage({
      workspaceId,
      feature: 'voice_extraction',
      model: MODELS.SONNET,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
        cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
      },
    }).catch((err: unknown) => { logger.warn('Failed to record voice extraction AI usage', { err }); });

    const parsed: VoiceInsights = VoiceInsightsSchema.parse(JSON.parse(firstBlock.text.trim()));
    return parsed;
  },
};
