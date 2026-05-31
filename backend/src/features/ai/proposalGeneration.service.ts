import { z } from 'zod';
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { anthropic, MODELS } from '@/lib/ai';
import { ddb, TABLE } from '@/lib/ddb';
import { logger } from '@/lib/logger';
import { publishRealtimeEvent } from '@/lib/eventbridge';
import { REALTIME_EVENTS } from '@/constants/realtimeEvents';
import { recordUsage } from './usage.service';
import {
  PROPOSAL_SYSTEM_PROMPT,
  PROPOSAL_PROMPT_VERSION,
  SECTION_REFINE_SYSTEM_PROMPT,
  TITLE_SUGGESTION_SYSTEM_PROMPT,
} from './proposal.prompts';
import { getBrandVoiceSystemBlock } from '@/features/workspaces/brandVoice.helper';
import { proposalRepository } from '@/features/proposals/proposal.repository';
import type { ProposalSection } from '@/features/proposals/proposal.types';
import type { Tier } from '@/constants';

// ─── Tier Helper ───

async function getWorkspaceTierForGeneration(workspaceId: string): Promise<Tier> {
  const result = await ddb.send(
    new GetCommand({
      TableName: TABLE,
      Key: { PK: `WS#${workspaceId}`, SK: 'WORKSPACE' },
      ProjectionExpression: 'tier',
    }),
  );
  return ((result.Item as { tier?: Tier } | undefined)?.tier) ?? 'free';
}

// ─── Output Schemas ───

const ProposalGenerationSchema = z.object({
  sections: z.array(
    z.object({
      id: z.string(),
      type: z.enum(['cover', 'text', 'pricing', 'terms', 'signature']),
      title: z.string(),
      content: z.string(), // markdown
      order: z.number(),
    }),
  ),
});

const SectionRefineSchema = z.object({
  content: z.string(),
});

const TitleSuggestionSchema = z.object({
  titles: z.array(z.string()).length(3),
});

// ─── Helper: broadcast progress event ───

function broadcastProgress(
  workspaceId: string,
  proposalId: string,
  percent: number,
  message?: string,
): void {
  publishRealtimeEvent([`workspace:${workspaceId}`], {
    type: REALTIME_EVENTS.PROPOSAL_GENERATION_PROGRESS,
    proposalId,
    percent,
    message: message ?? `Generating proposal... ${percent}%`,
  }).catch((err) =>
    logger.warn('Failed to broadcast proposal generation progress', { err, proposalId, percent }),
  );
}

// ─── Main Service ───

export const proposalGenerationService = {
  /**
   * generateProposal — called by the ai-worker Lambda after an EventBridge event.
   * Loads the proposal from DDB, calls Anthropic Sonnet, saves sections back, and
   * broadcasts WebSocket progress events at 20 / 50 / 80 / 100 percent milestones.
   */
  async generateProposal(workspaceId: string, proposalId: string): Promise<void> {
    logger.info('Starting proposal generation', { workspaceId, proposalId });

    // Get workspace tier to determine model
    const tier = await getWorkspaceTierForGeneration(workspaceId);
    const model = tier === 'free' ? MODELS.HAIKU : MODELS.SONNET;

    // Load proposal
    const proposal = await proposalRepository.getById(workspaceId, proposalId);
    if (!proposal) {
      logger.warn('Proposal not found for generation', { workspaceId, proposalId });
      return;
    }

    // Milestone: 20% — we've loaded the proposal and are starting
    broadcastProgress(workspaceId, proposalId, 20, 'Building your proposal...');

    try {
      // Build user prompt from proposal context
      const pricingDescription = (() => {
        const { pricing } = proposal;
        if (pricing.mode === 'fixed') {
          return `Fixed price: $${(pricing.totalCents / 100).toFixed(2)}`;
        } else if (pricing.mode === 'hourly') {
          const rate = pricing.hourlyRateCents ? `$${(pricing.hourlyRateCents / 100).toFixed(2)}/hr` : 'TBD';
          const hours = pricing.estimatedHours ? `${pricing.estimatedHours} estimated hours` : '';
          return `Hourly rate: ${rate}${hours ? ', ' + hours : ''}. Total: $${(pricing.totalCents / 100).toFixed(2)}`;
        } else {
          // itemized
          const lines = pricing.lineItems.map(
            (li) =>
              `- ${li.description}: ${li.quantity} × $${(li.unitPriceCents / 100).toFixed(2)} = $${(li.totalCents / 100).toFixed(2)}`,
          );
          return `Itemized pricing:\n${lines.join('\n')}\nTotal: $${(pricing.totalCents / 100).toFixed(2)}`;
        }
      })();

      const userPrompt = [
        `PROPOSAL DETAILS`,
        `Title: ${proposal.title}`,
        `Template type: ${proposal.template}`,
        `Tone: ${proposal.tone}`,
        ``,
        proposal.contactName ? `Client name: ${proposal.contactName}` : null,
        proposal.contactEmail ? `Client email: ${proposal.contactEmail}` : null,
        proposal.dealName ? `Deal/Project name: ${proposal.dealName}` : null,
        ``,
        `BRIEF (client's situation, what they need, why they came to you):`,
        proposal.brief ?? '(No brief provided)',
        ``,
        `PRICING:`,
        pricingDescription,
        proposal.pricing.notes ? `Pricing notes: ${proposal.pricing.notes}` : null,
        ``,
        `Generate a complete sales proposal with sections for: cover, text (challenge + approach + why us), pricing narrative, terms, and signature.`,
        `Use the proposal details and brief above to write specific, relevant content. Match the "${proposal.tone}" tone throughout.`,
      ]
        .filter(Boolean)
        .join('\n');

      // Milestone: 50% — about to make the API call
      broadcastProgress(workspaceId, proposalId, 50, 'Drafting content with AI...');

      // Build system prompt with brand voice
      const systemBlocks: { type: 'text'; text: string; cache_control?: { type: 'ephemeral' } }[] = [
        {
          type: 'text',
          text: PROPOSAL_SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' },
        },
      ];
      const brandVoiceBlock = await getBrandVoiceSystemBlock(workspaceId);
      if (brandVoiceBlock) systemBlocks.push(brandVoiceBlock);

      // Call Anthropic with tool use for structured output (model depends on workspace tier)
      const response = await anthropic.messages.create({
        model,
        max_tokens: 4096,
        system: systemBlocks,
        tools: [
          {
            name: 'generate_proposal',
            description:
              'Generate a structured sales proposal with sections. Each section has an id, type, title, content (markdown), and order.',
            input_schema: {
              type: 'object' as const,
              properties: {
                sections: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: {
                        type: 'string',
                        description: 'Unique section id, e.g. "cover", "challenge", "pricing_narrative"',
                      },
                      type: {
                        type: 'string',
                        enum: ['cover', 'text', 'pricing', 'terms', 'signature'],
                        description: 'Section type',
                      },
                      title: { type: 'string', description: 'Section heading' },
                      content: {
                        type: 'string',
                        description: 'Section content in markdown format',
                      },
                      order: { type: 'number', description: 'Display order, starting at 1' },
                    },
                    required: ['id', 'type', 'title', 'content', 'order'],
                  },
                  description: 'Array of proposal sections',
                  minItems: 4,
                  maxItems: 8,
                },
              },
              required: ['sections'],
            },
          },
        ],
        tool_choice: { type: 'tool', name: 'generate_proposal' },
        messages: [{ role: 'user', content: userPrompt }],
      });

      // Milestone: 80% — AI call completed, parsing
      broadcastProgress(workspaceId, proposalId, 80, 'Finalizing proposal...');

      const toolUse = response.content.find((b) => b.type === 'tool_use');
      if (!toolUse || toolUse.type !== 'tool_use') {
        throw new Error('No tool use block in generation response');
      }

      const parsed = ProposalGenerationSchema.parse(toolUse.input);

      // Map to ProposalSection records
      const sections: ProposalSection[] = parsed.sections.map((s) => ({
        id: s.id,
        type: s.type,
        title: s.title,
        content: s.content,
        order: s.order,
      }));

      // Free tier: watermark the cover page content
      if (tier === 'free') {
        const coverSection = sections.find(s => s.type === 'cover');
        if (coverSection) {
          coverSection.content += '\n\n---\n*Generated with Salesler Free Plan*';
        }
      }

      // Compute cost
      const usage = response.usage as {
        input_tokens: number;
        output_tokens: number;
        cache_creation_input_tokens?: number;
        cache_read_input_tokens?: number;
      };

      const inputCostCents = (usage.input_tokens * 300) / 1_000_000;
      const outputCostCents = (usage.output_tokens * 1500) / 1_000_000;
      const cacheWriteCents =
        ((usage.cache_creation_input_tokens ?? 0) * 375) / 1_000_000;
      const cacheReadCents =
        ((usage.cache_read_input_tokens ?? 0) * 30) / 1_000_000;
      const aiCostCents = Math.ceil(
        inputCostCents + outputCostCents + cacheWriteCents + cacheReadCents,
      );

      const now = new Date().toISOString();

      // Save generated sections and update status to 'draft'
      await proposalRepository.update(workspaceId, proposal.SK, {
        sections,
        status: 'draft',
        aiModel: model,
        aiCostCents,
        updatedAt: now,
      });

      // Record AI usage (fire-and-forget)
      recordUsage({
        workspaceId,
        feature: 'proposal_generation',
        model,
        usage: {
          input_tokens: usage.input_tokens,
          output_tokens: usage.output_tokens,
          cache_creation_input_tokens: usage.cache_creation_input_tokens,
          cache_read_input_tokens: usage.cache_read_input_tokens,
        },
      }).catch((err) => logger.warn('Failed to record proposal AI usage', { err, proposalId }));

      // Milestone: 100% — done
      publishRealtimeEvent([`workspace:${workspaceId}`], {
        type: REALTIME_EVENTS.PROPOSAL_GENERATION_COMPLETE,
        proposalId,
        percent: 100,
        message: 'Proposal ready',
        promptVersion: PROPOSAL_PROMPT_VERSION,
      }).catch((err) =>
        logger.warn('Failed to broadcast proposal generation complete', { err, proposalId }),
      );

      logger.info('Proposal generation complete', {
        workspaceId,
        proposalId,
        sectionCount: sections.length,
        aiCostCents,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      logger.error('Proposal generation failed', err, { workspaceId, proposalId });

      // Update proposal with error state so UI can show meaningful feedback
      await proposalRepository
        .update(workspaceId, proposal.SK, {
          status: 'draft', // fall back to draft so user can retry
          generationError: errorMessage,
          updatedAt: new Date().toISOString(),
        })
        .catch((updateErr) =>
          logger.warn('Failed to update proposal error state', { updateErr, proposalId }),
        );

      // Broadcast failure event
      publishRealtimeEvent([`workspace:${workspaceId}`], {
        type: REALTIME_EVENTS.PROPOSAL_GENERATION_FAILED,
        proposalId,
        error: errorMessage,
      }).catch((e) =>
        logger.warn('Failed to broadcast proposal generation failure', { e, proposalId }),
      );

      throw err; // re-throw so ai-worker can decide on retry
    }
  },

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
    }).catch((err) => logger.warn('Failed to record section refine AI usage', { err }));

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
    }).catch((err) => logger.warn('Failed to record title suggestion AI usage', { err }));

    return parsed.titles;
  },
};

