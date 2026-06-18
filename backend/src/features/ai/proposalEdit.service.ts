import { z } from 'zod';
import { anthropic, MODELS } from '@/lib/ai';
import { logger } from '@/lib/logger';
import { recordUsage } from './usage.service';
import {
  SECTION_REFINE_SYSTEM_PROMPT,
  TITLE_SUGGESTION_SYSTEM_PROMPT,
} from './proposal.prompts';
import { getBrandVoiceSystemBlock } from '@/features/workspaces/brandVoice.helper';

// ─── Output Schemas ───

const SectionRefineSchema = z.object({
  content: z.string(),
});

const TitleSuggestionSchema = z.object({
  titles: z.array(z.string()).length(3),
});

// ─── Service ───

export const proposalEditService = {
  /**
   * refineSectionWithAI — called synchronously by the API.
   * Uses Haiku for speed. Returns new content string; caller handles saving.
   */
  async refineSectionWithAI(
    workspaceId: string,
    proposalId: string,
    sectionId: string,
    currentContent: string,
    instruction: string,
  ): Promise<string> {
    logger.info('Refining proposal section with AI', { workspaceId, proposalId, sectionId });

    const userPrompt = [
      `CURRENT SECTION CONTENT:`,
      currentContent,
      ``,
      `INSTRUCTION:`,
      instruction,
    ].join('\n');

    const refineSystemBlocks: { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] = [
      {
        type: 'text',
        text: SECTION_REFINE_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ];
    const refineVoiceBlock = await getBrandVoiceSystemBlock(workspaceId);
    if (refineVoiceBlock) refineSystemBlocks.push(refineVoiceBlock);

    const response = await anthropic.messages.create({
      model: MODELS.HAIKU,
      max_tokens: 2048,
      system: refineSystemBlocks,
      tools: [
        {
          name: 'rewrite_section',
          description: 'Return the rewritten section content',
          input_schema: {
            type: 'object' as const,
            properties: {
              content: {
                type: 'string',
                description: 'The rewritten section content in markdown',
              },
            },
            required: ['content'],
          },
        },
      ],
      tool_choice: { type: 'tool', name: 'rewrite_section' },
      messages: [{ role: 'user', content: userPrompt }],
    });

    const toolUse = response.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('No tool use block in section refinement response');
    }

    const parsed = SectionRefineSchema.parse(toolUse.input);

    // Record usage (fire-and-forget)
    recordUsage({
      workspaceId,
      feature: 'proposal_section_refine',
      model: MODELS.HAIKU,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (
          response.usage as { cache_creation_input_tokens?: number }
        ).cache_creation_input_tokens,
        cache_read_input_tokens: (
          response.usage as { cache_read_input_tokens?: number }
        ).cache_read_input_tokens,
      },
    }).catch((err: unknown) => { logger.warn('Failed to record section refine AI usage', { err }); });

    logger.info('Section refined successfully', { workspaceId, proposalId, sectionId });
    return parsed.content;
  },

  /**
   * suggestTitle — called synchronously by the API.
   * Uses Haiku for speed. Returns 3 title options.
   */
  async suggestTitle(
    workspaceId: string,
    opts: { dealId?: string; contactName?: string; brief?: string },
  ): Promise<string[]> {
    const userPrompt = [
      'Suggest 3 proposal titles given this context:',
      opts.contactName ? `Client: ${opts.contactName}` : null,
      opts.dealId ? `Deal ID: ${opts.dealId}` : null,
      opts.brief ? `Brief summary: ${opts.brief}` : null,
      '',
      'Return exactly 3 distinct, specific, concise titles.',
    ]
      .filter(Boolean)
      .join('\n');

    const titleSystemBlocks: { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] = [
      {
        type: 'text',
        text: TITLE_SUGGESTION_SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      },
    ];
    const titleVoiceBlock = await getBrandVoiceSystemBlock(workspaceId);
    if (titleVoiceBlock) titleSystemBlocks.push(titleVoiceBlock);

    const response = await anthropic.messages.create({
      model: MODELS.HAIKU,
      max_tokens: 256,
      system: titleSystemBlocks,
      tools: [
        {
          name: 'suggest_titles',
          description: 'Return exactly 3 proposal title suggestions',
          input_schema: {
            type: 'object' as const,
            properties: {
              titles: {
                type: 'array',
                items: { type: 'string' },
                description: 'Array of exactly 3 title suggestions',
                minItems: 3,
                maxItems: 3,
              },
            },
            required: ['titles'],
          },
        },
      ],
      tool_choice: { type: 'tool', name: 'suggest_titles' },
      messages: [{ role: 'user', content: userPrompt }],
    });

    const toolUse = response.content.find((b) => b.type === 'tool_use');
    if (!toolUse || toolUse.type !== 'tool_use') {
      throw new Error('No tool use block in title suggestion response');
    }

    const parsed = TitleSuggestionSchema.parse(toolUse.input);

    // Record usage (fire-and-forget)
    recordUsage({
      workspaceId,
      feature: 'proposal_title_suggest',
      model: MODELS.HAIKU,
      usage: {
        input_tokens: response.usage.input_tokens,
        output_tokens: response.usage.output_tokens,
        cache_creation_input_tokens: (
          response.usage as { cache_creation_input_tokens?: number }
        ).cache_creation_input_tokens,
        cache_read_input_tokens: (
          response.usage as { cache_read_input_tokens?: number }
        ).cache_read_input_tokens,
      },
    }).catch((err: unknown) => { logger.warn('Failed to record title suggestion AI usage', { err }); });

    return parsed.titles;
  },
};
