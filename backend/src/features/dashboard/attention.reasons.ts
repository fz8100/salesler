import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { recordUsage } from '@/features/ai/usage.service';
import { ATTENTION_SYSTEM_PROMPT, buildAttentionUserPrompt } from './attention.prompts';
import type { AttentionCard } from './dashboard.types';

export async function getAiReasons(
  workspaceId: string,
  cards: AttentionCard[],
): Promise<{ dealId: string; reason: string }[]> {
  const prompt = buildAttentionUserPrompt(
    cards.map((c) => ({
      dealId: c.dealId,
      dealName: c.dealName,
      value: c.value,
      stage: c.stageName,
      factors: c.factors,
    })),
  );

  const response = await anthropic.messages.create({
    model: MODELS.HAIKU,
    max_tokens: 300,
    temperature: 0.3,
    system: [{ type: 'text', text: ATTENTION_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: prompt }],
  });

  await recordUsage({
    workspaceId,
    feature: 'attention_reasoning',
    model: MODELS.HAIKU,
    usage: {
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_creation_input_tokens: (response.usage as { cache_creation_input_tokens?: number }).cache_creation_input_tokens,
      cache_read_input_tokens: (response.usage as { cache_read_input_tokens?: number }).cache_read_input_tokens,
    },
  });

  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');

  try {
    return JSON.parse(text) as { dealId: string; reason: string }[];
  } catch {
    logger.warn('Failed to parse AI attention reasons', { text });
    return [];
  }
}
